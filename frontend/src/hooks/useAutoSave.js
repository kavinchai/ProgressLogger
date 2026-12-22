import { useRef, useState } from "react";
import { errorMessage } from "../utils/errors";

/**
 * Saves a sheet as you go, like iOS: when focus leaves one of its fields
 * (`flush`, for the form's onBlur) and when it closes (`close`: Done, swipe
 * down, tap outside, Esc). `save(values)` runs only when the values changed
 * since the last save and `ready` says they're complete; an unfinished entry
 * is dropped on close. Saves run one at a time, so leaving a field and
 * tapping Done saves once. While `hold` is true changed values aren't saved
 * and the sheet stays open; `held` says that's happened to what's typed now.
 * `unsaved`: the values it opens with aren't saved yet, so closing saves them.
 */
export default function useAutoSave({
	values,
	ready,
	hold = false,
	unsaved = false,
	save,
	onClose,
}) {
	const latest = useRef();
	latest.current = { values, ready, hold, save, onClose };
	const saved = useRef(unsaved ? null : JSON.stringify(values));
	const queue = useRef(Promise.resolve(true));
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const [heldValues, setHeldValues] = useState(null);

	function flush() {
		queue.current = queue.current.then(async () => {
			const { values, ready, hold, save } = latest.current;
			const snapshot = JSON.stringify(values);
			if (snapshot === saved.current || !ready) return true;
			if (hold) {
				setHeldValues(snapshot);
				return false;
			}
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

	const held = hold && heldValues === JSON.stringify(values);
	return { flush, close, saving, error, held };
}
