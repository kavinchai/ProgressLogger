import { useState, useEffect, useCallback } from "react";
import api from "../api";
import useAuthStore from "../store/authStore";
import useNetworkStore from "../store/networkStore";
import useOutboxStore, { finishChange } from "../store/outboxStore";
import { isNetworkError, isUnavailable } from "../utils/errors";
import { clearSavedData, loadSaved, save } from "../utils/offlineCache";
import { applyChange, dataFor, withChanges } from "../utils/pendingChanges";

// One cache shared by every useFetch caller, keyed by endpoint. A page shows
// cached data instantly and revalidates in the background (data can change
// outside the app, e.g. via the MCP server), so switching pages doesn't
// re-download everything before rendering. Cleared on logout / user change.
// Each endpoint is also saved on the phone, so the app opens offline.
// The cache holds the server's data; changes still waiting to upload are added
// on the way to the screen (see `shown`).
const cache = new Map(); // endpoint -> data
const inflight = new Map(); // endpoint -> promise
const latestRequest = new Map(); // endpoint -> request id (newest wins)
const listeners = new Map(); // endpoint -> Set<(patch) => void>
let requestId = 0;

export function clearFetchCache() {
	cache.clear();
	inflight.clear();
	latestRequest.clear();
}

const currentUser = () => useAuthStore.getState().username;

const shown = (endpoint) =>
	withChanges(endpoint, cache.get(endpoint), useOutboxStore.getState().changes);

// Something was saved offline, undone or uploaded: show it everywhere. Only the
// data it's part of is drawn again.
useOutboxStore.subscribe((state, prev) => {
	if (state.changes === prev.changes) return;
	const key = (c) => `${c.id} ${c.url}`;
	const before = new Set(prev.changes.map(key));
	const after = new Set(state.changes.map(key));
	const affected = [...prev.changes, ...state.changes]
		.filter((c) => !(before.has(key(c)) && after.has(key(c))))
		.map((c) => dataFor(c.method, c.url));
	for (const endpoint of new Set(affected)) {
		if (cache.has(endpoint)) notify(endpoint, { data: shown(endpoint) });
	}
});

// Waited for before loading anything: the upload of offline changes.
let before = null;
export function loadAfter(fn) {
	before = fn;
}

let uploads = 0; // offline changes uploaded so far

async function load(endpoint) {
	const seen = uploads;
	const res = await api.get(endpoint);
	if (seen === uploads) return res;
	// Something uploaded meanwhile, which this may be missing: load it again.
	await before?.();
	return load(endpoint);
}

useAuthStore.subscribe((state, prev) => {
	if (!state.authenticated || state.username !== prev.username) {
		clearFetchCache();
	}
	if (!state.authenticated) clearSavedData();
});

// Back online: reload whatever is on screen.
useNetworkStore.subscribe((state, prev) => {
	if (prev.offline && !state.offline) refreshAll();
});

function notify(endpoint, patch) {
	listeners.get(endpoint)?.forEach((fn) => fn(patch));
}

// Loads an endpoint. Resolves to whether its data is now the latest (false:
// couldn't be loaded), and never rejects.
function revalidate(endpoint, { force = false } = {}) {
	if (!force && inflight.has(endpoint)) return inflight.get(endpoint);
	const id = ++requestId;
	latestRequest.set(endpoint, id);
	const uploading = before?.();
	const request = uploading
		? uploading.then(() => load(endpoint))
		: load(endpoint);
	// Replaced by a newer load: finished when that one is. Replaced by what a
	// save returned: finished already.
	const replaced = () => {
		const newer = inflight.get(endpoint);
		return newer && newer !== promise ? newer : true;
	};
	const promise = request
		.then((res) => {
			if (latestRequest.get(endpoint) !== id) return replaced();
			cache.set(endpoint, res.data);
			save(currentUser(), endpoint, res.data);
			notify(endpoint, { data: shown(endpoint), loading: false, error: null });
			return true;
		})
		.catch((err) => {
			if (latestRequest.get(endpoint) !== id) return replaced();
			// Offline with saved data: keep showing it (the banner says so). The same
			// while the server's database is down.
			if ((isNetworkError(err) || isUnavailable(err)) && cache.has(endpoint)) {
				notify(endpoint, { loading: false, error: null });
				return false;
			}
			notify(endpoint, {
				loading: false,
				error: err.message ?? "Failed to load data",
			});
			return false;
		})
		.finally(() => {
			if (inflight.get(endpoint) === promise) inflight.delete(endpoint);
		});
	inflight.set(endpoint, promise);
	return promise;
}

/** Reloads an endpoint now and updates every screen showing it. */
export function refreshEndpoint(endpoint) {
	return revalidate(endpoint, { force: true });
}

/**
 * Replaces an endpoint's data with what a save returned, on every screen. A
 * load already on its way is older, so it's ignored.
 */
export function setCached(endpoint, data) {
	latestRequest.set(endpoint, ++requestId);
	cache.set(endpoint, data);
	save(currentUser(), endpoint, data);
	notify(endpoint, { data, loading: false, error: null });
}

/** Makes an uploaded change part of the server's data; `saved` is its answer. */
export function saveUploaded(change, saved) {
	uploads++;
	const endpoint = dataFor(change.method, change.url);
	const data = cache.get(endpoint) ?? loadSaved(currentUser(), endpoint);
	const realId = addedId(change, saved);
	if (Array.isArray(data)) {
		const next = applyChange(data, { ...change, tempId: realId });
		cache.set(endpoint, next);
		save(currentUser(), endpoint, next);
	}
	finishChange(change, realId);
}

// A new meal comes back inside its day: the newest one that matches.
function addedId({ method, url, body }, saved) {
	if (method !== "post") return null;
	if (!url.endsWith("/meals")) return saved?.id;
	const ids = (saved?.meals ?? [])
		.filter(
			(m) =>
				(m.mealName ?? null) === (body.mealName ?? null) &&
				(m.mealLabel ?? null) === (body.mealLabel ?? null) &&
				m.calories === body.calories,
		)
		.map((m) => m.id);
	return ids.length > 0 ? Math.max(...ids) : null;
}

/**
 * Reloads every endpoint a screen is currently showing (pull to refresh).
 * Without `force`, one that's already loading isn't loaded twice.
 */
export function refreshAll({ force = true } = {}) {
	const onScreen = [...listeners].filter(([, fns]) => fns.size > 0);
	return Promise.all(
		onScreen.map(([endpoint]) => revalidate(endpoint, { force })),
	);
}

// Every endpoint the signed-in screens load.
const ALL_DATA = [
	"/workouts",
	"/nutrition",
	"/weight",
	"/steps",
	"/progress/prs",
	"/progress/strength",
	"/profile/goals",
];

/**
 * Downloads all of the user's data and saves it on the phone, so
 * every screen works offline, not just the ones already opened. Run at
 * sign-in and after a Face ID unlock. Calls onProgress(endpoint) as each
 * piece finishes (saved or not). Never rejects.
 */
export function prefetchAll(onProgress = () => {}) {
	return Promise.all(
		ALL_DATA.map((endpoint) =>
			revalidate(endpoint).then(() => onProgress(endpoint)),
		),
	);
}

function initialState(endpoint) {
	if (!cache.has(endpoint)) {
		const saved = loadSaved(currentUser(), endpoint);
		if (saved !== undefined) cache.set(endpoint, saved);
	}
	return cache.has(endpoint)
		? { data: shown(endpoint), loading: false, error: null }
		: { data: [], loading: true, error: null };
}

export default function useFetch(endpoint) {
	const [state, setState] = useState(() => initialState(endpoint));

	useEffect(() => {
		setState(initialState(endpoint));
		const listener = (patch) => setState((s) => ({ ...s, ...patch }));
		if (!listeners.has(endpoint)) listeners.set(endpoint, new Set());
		listeners.get(endpoint).add(listener);
		revalidate(endpoint);
		return () => {
			listeners.get(endpoint).delete(listener);
		};
	}, [endpoint]);

	const refetch = useCallback(
		() => revalidate(endpoint, { force: true }),
		[endpoint],
	);
	return { ...state, refetch };
}
