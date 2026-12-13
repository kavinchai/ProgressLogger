import { useState } from "react";
import { readString, writeString } from "../utils/storage";

/**
 * Whether the swipe hint stored under `key` still shows, and a function that
 * hides it for good (call it on the first swipe).
 */
export default function useSwipeHint(key) {
	const [shown, setShown] = useState(() => !readString(key));
	const hide = () => {
		writeString(key, "seen");
		setShown(false);
	};
	return [shown, hide];
}
