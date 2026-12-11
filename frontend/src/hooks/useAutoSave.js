import { useRef, useState } from "react";
import { errorMessage } from "../utils/errors";

/**
 * Saves a sheet as you go, like iOS: when focus leaves one of its fields
 * (`flush`, for the form's onBlur) and when it closes (`close`: Done, swipe
 * down, tap outside, Esc). `save(values)` runs only when the values changed
 * since the last save and `ready` says they're complete; an unfinished entry
 * is dropped on close. Saves run one at a time, so leaving a field and
 * tapping Done saves once.
 */
export default function useAutoSave({ values, ready, save, onClose }) {
	const latest = useRef();
	latest.current = { values, ready, save, onClose };
	const saved = useRef(JSON.stringify(values));
	const queue = useRef(Promise.resolve(true));
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	function flush() {
		queue.current = queue.current.then(async () => {
			const { values, ready, save } = latest.current;
			const snapshot = JSON.stringify(values);
			if (snapshot === saved.current || !ready) return true;
			setSaving(true);
			setError("");
			try {
				await save(values);
				saved.current = snapshot;
				return true;
			} catch (ex) {
				setError(errorMessage(ex, "Couldn't save. Try again."));
				return false;
			} finally {
				setSaving(false);
			}
		});
		return queue.current;
	}

	// Resolves false when a save failed and the sheet stays open.
	async function close() {
		const ok = await flush();
		if (ok) latest.current.onClose();
		return ok;
	}

	return { flush, close, saving, error };
}
