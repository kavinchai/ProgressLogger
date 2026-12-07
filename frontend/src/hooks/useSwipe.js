import { useRef } from "react";
import { tapLight, tapSelection } from "../native/haptics";

const MIN_DISTANCE = 50;
// A quick flick counts from a shorter distance.
const FLICK_DISTANCE = 20;
const FLICK_SPEED = 0.4; // px per ms
const SPRING = "cubic-bezier(0.32, 0.72, 0, 1)";
const OUT_MS = 160;
const IN_MS = 320;

const reducedMotion = () =>
	window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Horizontal swipe on touch screens. Returns handlers to spread on an element:
 * a left swipe calls `onLeft`, a right swipe calls `onRight`. Mostly-vertical
 * drags are ignored so the page still scrolls.
 *
 * The element follows the finger while dragging. A swipe slides it off to the
 * side, swaps the content, then slides the new content in from the other side.
 * When `canLeft` / `canRight` is false that way only stretches and springs back
 * (with a tick). A quick flick counts too, and the page leaves at the
 * finger's speed.
 */
export default function useSwipe({
	onLeft,
	onRight,
	canLeft = true,
	canRight = true,
}) {
	const start = useRef(null);

	function slide(el, x, ms, easing) {
		el.style.transition = ms ? `transform ${ms}ms ${easing}` : "none";
		el.style.transform = x ? `translateX(${x}px)` : "";
	}

	return {
		onTouchStart(e) {
			// Rows that swipe to delete keep their own gesture, and touches in
			// sheets or menus (portals, outside this element) don't count.
			if (
				!e.currentTarget.contains(e.target) ||
				e.target.closest?.(".swipe-row-main, [data-no-page-swipe]")
			) {
				start.current = null;
				return;
			}
			const t = e.touches[0];
			const now = Date.now();
			start.current = {
				x: t.clientX,
				y: t.clientY,
				axis: null,
				prev: { x: t.clientX, t: now },
				last: { x: t.clientX, t: now },
			};
		},
		onTouchMove(e) {
			const s = start.current;
			if (!s || reducedMotion()) return;
			const t = e.touches[0];
			const dx = t.clientX - s.x;
			const dy = t.clientY - s.y;
			s.prev = s.last;
			s.last = { x: t.clientX, t: Date.now() };
			if (!s.axis) {
				if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
				s.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? "x" : "y";
			}
			if (s.axis !== "x") return;
			const blocked = (dx < 0 && !canLeft) || (dx > 0 && !canRight);
			slide(e.currentTarget, blocked ? dx / 3 : dx, 0);
		},
		onTouchEnd(e) {
			const s = start.current;
			if (!s) return;
			start.current = null;
			const el = e.currentTarget;
			const t = e.changedTouches[0];
			const dx = t.clientX - s.x;
			const dy = t.clientY - s.y;
			// Speed of the last finger movement, in the swipe's direction.
			const v =
				((s.last.x - s.prev.x) / Math.max(s.last.t - s.prev.t, 1)) *
				Math.sign(dx);
			const isSwipe =
				s.axis !== "y" &&
				Math.abs(dx) >= Math.abs(dy) * 1.5 &&
				(Math.abs(dx) >= MIN_DISTANCE ||
					(Math.abs(dx) >= FLICK_DISTANCE && v >= FLICK_SPEED));
			const go = dx < 0 ? onLeft : onRight;
			const allowed = dx < 0 ? canLeft : canRight;
			if (isSwipe) (allowed ? tapLight : tapSelection)();

			if (reducedMotion()) {
				if (isSwipe) go?.();
				return;
			}
			if (!isSwipe || !allowed) {
				slide(el, 0, IN_MS, SPRING);
				return;
			}
			const width = el.offsetWidth || window.innerWidth;
			const dir = dx < 0 ? -1 : 1;
			// Keep the finger's speed on the way out, never slower than OUT_MS.
			const outMs = Math.round(
				Math.min(
					OUT_MS,
					Math.max(80, (width - Math.abs(dx)) / Math.max(v, 0.01)),
				),
			);
			slide(el, dir * width, outMs, "linear");
			setTimeout(() => {
				go?.();
				slide(el, -dir * width, 0);
				requestAnimationFrame(() =>
					requestAnimationFrame(() => slide(el, 0, IN_MS, SPRING)),
				);
			}, outMs);
		},
	};
}
