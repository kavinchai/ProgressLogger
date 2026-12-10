import { useEffect, useState } from "react";

/**
 * Where to draw a menu that opens under its button, and closing it on a tap
 * outside, Escape or a scroll. The menu is portalled to the top of the page
 * (cards clip their contents), at a fixed spot `gap` px under the button.
 * Returns the menu's `style`.
 */
export default function usePopover({
	open,
	setOpen,
	triggerRef,
	listRef,
	gap,
}) {
	const [position, setPosition] = useState(null);

	useEffect(() => {
		if (!open) return;
		const rect = triggerRef.current?.getBoundingClientRect();
		if (rect) {
			setPosition({
				top: rect.bottom + gap,
				right: Math.max(window.innerWidth - rect.right, 8),
			});
		}
		function onPointerDown(e) {
			if (
				!triggerRef.current?.contains(e.target) &&
				!listRef.current?.contains(e.target)
			) {
				setOpen(false);
			}
		}
		function onKeyDown(e) {
			if (e.key === "Escape") setOpen(false);
		}
		// A fixed menu would float away from its button.
		function onScroll(e) {
			if (!listRef.current?.contains(e.target)) setOpen(false);
		}
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		window.addEventListener("scroll", onScroll, true);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("scroll", onScroll, true);
		};
	}, [open, setOpen, triggerRef, listRef, gap]);

	return position ?? undefined;
}
