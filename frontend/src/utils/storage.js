// localStorage that never throws: private mode or a full disk just means the
// value isn't kept, never a crash.

export function readString(key) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function writeString(key, value) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Not kept this time.
	}
}

export function remove(key) {
	try {
		localStorage.removeItem(key);
	} catch {
		// Nothing to do.
	}
}

/** The saved value, or `fallback` when there's none or it can't be read. */
export function readJSON(key, fallback) {
	try {
		const raw = localStorage.getItem(key);
		return raw === null ? fallback : JSON.parse(raw);
	} catch {
		return fallback;
	}
}

export function writeJSON(key, value) {
	writeString(key, JSON.stringify(value));
}
