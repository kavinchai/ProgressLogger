// Uploads what was saved offline, in order, once the server can be reached.
import api from "./index";
import { SAVE_TIMEOUT_MS } from "./offline";
import useNetworkStore from "../store/networkStore";
import useOutboxStore, { markSent, removeChange } from "../store/outboxStore";
import { loadAfter, saveUploaded } from "../hooks/useFetch";

const RETRY_MS = 30000;
// A change the server fails on this many times, while everything else works, is
// given up on so it can't hold back the ones after it.
const MAX_TRIES = 5;
const tries = new Map(); // change id -> server errors so far

const next = () => useOutboxStore.getState().changes[0];

/** True when the server won't ever take this change. */
async function turnedDown(change, status) {
	if ([400, 404, 422].includes(status)) return true;
	if (status !== 500) return false;
	// Is it this change, or is the server having trouble with everything?
	const working = await api.get("/weight").then(
		() => true,
		() => false,
	);
	if (!working) return false;
	tries.set(change.id, (tries.get(change.id) ?? 0) + 1);
	return tries.get(change.id) >= MAX_TRIES;
}

async function upload() {
	for (let change = next(); change; change = next()) {
		const { method, url, params, body } = change;
		if (!change.sent) markSent(change.id);
		try {
			const res = await api.request({
				method,
				url,
				params,
				data: body,
				timeout: SAVE_TIMEOUT_MS,
				uploading: true,
			});
			// Someone else signed in meanwhile: this queue is theirs now.
			if (next()?.id !== change.id) return;
			saveUploaded(change, res.data);
		} catch (ex) {
			const status = ex.response?.status;
			// Offline, server trouble or signed out: keep it for next time.
			if (!(await turnedDown(change, status))) return;
			removeChange(change.id);
			// Deleting something already gone is fine.
			if (!(method === "delete" && status === 404))
				useOutboxStore.setState((s) => ({ rejected: s.rejected + 1 }));
		}
	}
}

/**
 * Uploads everything waiting; null when there's nothing to upload. Doesn't try
 * when the phone says it has no connection, unless `always` (it can be wrong).
 */
export function syncChanges({ always = false } = {}) {
	const { uploading } = useOutboxStore.getState();
	if (uploading || !next()) return uploading;
	if (navigator.onLine === false && !always) return null;
	const promise = upload().finally(() =>
		useOutboxStore.setState({ uploading: null }),
	);
	useOutboxStore.setState({ uploading: promise });
	return promise;
}

/**
 * Keeps the queue moving while signed in: when something's saved, the
 * connection comes back, the app is opened again, and every 30 seconds.
 * Returns a function that stops it.
 */
export function startSync() {
	// Data loaded before the upload finishes would be missing what's uploading.
	loadAfter(() => syncChanges());
	const onVisible = () => {
		if (document.visibilityState === "visible") syncChanges({ always: true });
	};
	const stops = [
		useOutboxStore.subscribe((state, prev) => {
			if (state.changes.length > prev.changes.length) syncChanges();
		}),
		useNetworkStore.subscribe((state, prev) => {
			if (prev.offline && !state.offline) syncChanges();
		}),
	];
	const timer = setInterval(onVisible, RETRY_MS);
	document.addEventListener("visibilitychange", onVisible);
	syncChanges();
	return () => {
		loadAfter(null);
		stops.forEach((stop) => stop());
		clearInterval(timer);
		document.removeEventListener("visibilitychange", onVisible);
	};
}
