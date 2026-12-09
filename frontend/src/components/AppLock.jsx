import { useCallback, useEffect, useRef, useState } from "react";
import { ScanFace } from "lucide-react";
import {
	biometryType,
	isLockOn,
	syncPrivacyCover,
	unlockWithBiometrics,
} from "../native/biometricLock";
import { prefetchAll } from "../hooks/useFetch";
import "./AppLock.css";

const RELOCK_AFTER_MS = 5 * 60 * 60_000;
// When you last left the app unlocked. Saved, because iOS often closes apps
// in the background and a quick reopen shouldn't ask again.
const LEFT_AT_KEY = "progresslog-left-unlocked-at";

function awayTooLong() {
	const leftAt = Number(localStorage.getItem(LEFT_AT_KEY));
	return !leftAt || Date.now() - leftAt > RELOCK_AFTER_MS;
}

/**
 * Face ID unlock (iPhone app, turned on in Settings): covers the app when you
 * open it or come back after more than 5 hours away. The page stays
 * mounted underneath, so nothing you were doing is lost.
 */
export default function AppLock({ children }) {
	const [locked, setLocked] = useState(() => isLockOn() && awayTooLong());
	const [asking, setAsking] = useState(false);
	const [method, setMethod] = useState("Face ID");
	const lockedRef = useRef(locked);
	const askingRef = useRef(false);

	useEffect(() => {
		lockedRef.current = locked;
	}, [locked]);

	const unlock = useCallback(async () => {
		if (askingRef.current) return;
		askingRef.current = true;
		setAsking(true);
		const ok = await unlockWithBiometrics("Unlock Progress Logger");
		askingRef.current = false;
		setAsking(false);
		if (ok) {
			setLocked(false);
			prefetchAll();
		}
	}, []);

	useEffect(() => {
		syncPrivacyCover();
		biometryType().then((type) => {
			if (type === "touchID") setMethod("Touch ID");
		});
		function onVisibility() {
			if (document.visibilityState === "hidden") {
				if (!lockedRef.current)
					localStorage.setItem(LEFT_AT_KEY, String(Date.now()));
			} else if (isLockOn() && awayTooLong()) {
				setLocked(true);
			}
		}
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, []);

	// Ask straight away whenever the app locks.
	useEffect(() => {
		if (locked) unlock();
	}, [locked, unlock]);

	return (
		<>
			{children}
			{locked && (
				<div
					className="app-lock"
					role="dialog"
					aria-modal="true"
					aria-label="Progress Logger is locked"
				>
					<ScanFace size={48} aria-hidden="true" className="app-lock-icon" />
					<p className="app-lock-title">Progress Logger is locked</p>
					<button
						type="button"
						className="btn btn-primary"
						onClick={unlock}
						disabled={asking}
					>
						Unlock with {method}
					</button>
				</div>
			)}
		</>
	);
}
