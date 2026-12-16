import { create } from "zustand";
import useAuthStore from "./authStore";
import { storeFirst } from "../utils/offlineCache";
import { readJSON, remove } from "../utils/storage";

// Saves waiting to upload, oldest first, kept on the phone per user. Unlike
// the saved data they outlive signing out: an expired sign-in mustn't lose
// what was logged offline. api/index.js adds to it, api/sync.js uploads it.
const key = (user) => `progresslog-outbox:${user}`;
const currentUser = () => useAuthStore.getState().username;
const load = (user) => (user ? readJSON(key(user), []) : []);

const useOutboxStore = create(() => ({
	changes: load(currentUser()),
	// The upload in progress, a promise, or null.
	uploading: null,
	// True when the last try got nowhere, until one works.
	stalled: false,
	// Changes the server turned down, until the app has said so.
	rejected: 0,
}));

// Always works from what's on the phone, so two open tabs don't overwrite
// each other. Throws when the phone won't store it.
function update(fn) {
	const user = currentUser();
	const changes = fn(load(user));
	if (changes.length > 0) storeFirst(key(user), JSON.stringify(changes));
	else remove(key(user));
	useOutboxStore.setState({ changes });
}

export function addChange(change) {
	update((changes) => [...changes, change]);
}

export function removeChange(id) {
	update((changes) => changes.filter((c) => c.id !== id));
}

/** Whether the server may have the change, for all the phone knows. */
export function markSent(id, sent = true) {
	update((changes) => changes.map((c) => (c.id === id ? { ...c, sent } : c)));
}

// ── Temporary ids ──

// Temporary id → the server's, for a sheet still open from before the upload.
const realIds = new Map();
let lastTempId = 0;

/** A negative id no other change on this phone has. */
export function newTempId() {
	lastTempId = Math.min(lastTempId - 1, -Date.now());
	return lastTempId;
}

export function withRealIds(url) {
	return url.replace(/-\d+(?=\/|$)/g, (id) => realIds.get(Number(id)) ?? id);
}

/** An uploaded change leaves the queue; those after it use its real id. */
export function finishChange({ id, tempId }, realId) {
	if (realId != null) realIds.set(tempId, realId);
	update((changes) =>
		changes
			.filter((c) => c.id !== id)
			.map((c) => ({ ...c, url: withRealIds(c.url) })),
	);
}

/** Forgets everything waiting: the account was deleted. */
export function clearOutbox() {
	update(() => []);
}

useAuthStore.subscribe((state, prev) => {
	if (state.username === prev.username) return;
	// Still signed in under another name: the username was changed.
	if (state.authenticated && prev.authenticated && prev.username) {
		const changes = load(prev.username);
		remove(key(prev.username));
		if (changes.length > 0) update(() => changes);
	}
	useOutboxStore.setState({ changes: load(state.username), rejected: 0 });
});

// Another tab changed the queue.
if (typeof window !== "undefined") {
	window.addEventListener("storage", (e) => {
		if (e.key === key(currentUser()))
			useOutboxStore.setState({ changes: load(currentUser()) });
	});
}

export default useOutboxStore;
