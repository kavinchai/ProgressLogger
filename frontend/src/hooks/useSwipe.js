import { useEffect, useRef } from "react";
import { tapLight, tapSelection } from "../native/haptics";

const MIN_DISTANCE = 50;
// A quick flick counts from a shorter distance.
const FLICK_DISTANCE = 20;
const FLICK_SPEED = 0.4; // px per ms
const OUT_MS = 160;
// Pages settle in (or spring back) on a plain cubic-bezier, not a --spring-*
// token: iOS only runs cubic-bezier slides off the main thread, so a linear()
// spring stutters while the new day or month renders.
const SPRING_IN = "458ms cubic-bezier(0.25, 1, 0.3, 1)";

const reducedMotion = () =>
	window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Mouse, arrow keys and trackpad paging are for the website only.
const inApp = () => document.documentElement.classList.contains("ios-app");
// A sideways trackpad swipe pages after this much travel, once per gesture.
const WHEEL_DISTANCE = 60;
const WHEEL_GAP_MS = 200;
// Rows that swipe to delete or scroll sideways keep their own gesture, and a
// sheet over the page doesn't move it.
const OWN_GESTURE = ".swipe-row-main, .modal-overlay, [data-no-page-swipe]";
const TYPING = "input, textarea, select, [contenteditable='true']";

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
 *
 * On the website the same page also moves with a mouse drag, the ← → keys
 * (unless `keys` is false) and a sideways trackpad swipe.
 */
export default function useSwipe({
	onLeft,
	onRight,
	canLeft = true,
	canRight = true,
	keys = true,
}) {
	const start = useRef(null);
	const el = useRef(null);
	const latest = useRef();
	latest.current = { onLeft, onRight, canLeft, canRight, keys };

	function slide(node, x, ms, easing) {
		node.style.transition =
			ms === SPRING_IN
				? `transform ${SPRING_IN}`
				: ms
					? `transform ${ms}ms ${easing}`
					: "none";
		node.style.transform = x ? `translateX(${x}px)` : "";
	}

	// Slides the page off towards `dir` (-1 left, 1 right), swaps it, and
	// slides the new one in from the other side.
	function turn(node, dir) {
		const go = dir < 0 ? latest.current.onLeft : latest.current.onRight;
		if (!node || reducedMotion()) {
			go?.();
			return;
		}
		const width = node.offsetWidth || window.innerWidth;
		slide(node, dir * width, OUT_MS, "linear");
		setTimeout(() => {
			go?.();
			slide(node, -dir * width, 0);
			requestAnimationFrame(() =>
				requestAnimationFrame(() => slide(node, 0, SPRING_IN)),
			);
		}, OUT_MS);
	}

	// A page turn from the keyboard or trackpad, if that way has a page.
	function step(dir) {
		const allowed = dir < 0 ? latest.current.canLeft : latest.current.canRight;
		if (allowed) turn(el.current, dir);
	}

	// ← → keys.
	useEffect(() => {
		if (inApp()) return;
		function onKey(e) {
			if (!latest.current.keys) return;
			if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
			if (
				e.defaultPrevented ||
				e.altKey ||
				e.ctrlKey ||
				e.metaKey ||
				e.shiftKey
			)
				return;
			if (
				e.target.closest?.(TYPING) ||
				document.querySelector("dialog[open], [role='dialog']")
			)
				return;
			step(e.key === "ArrowRight" ? -1 : 1);
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	// Sideways trackpad swipes: page once, then wait for the gesture to end.
	const wheel = useRef({ dx: 0, done: false, timer: null });
	function onWheel(e) {
		if (inApp() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
		if (e.target.closest?.(".modal-overlay, [data-no-page-swipe]")) return;
		const w = wheel.current;
		clearTimeout(w.timer);
		w.timer = setTimeout(() => {
			w.dx = 0;
			w.done = false;
		}, WHEEL_GAP_MS);
		if (w.done) return;
		w.dx += e.deltaX;
		if (Math.abs(w.dx) >= WHEEL_DISTANCE) {
			w.done = true;
			step(w.dx > 0 ? -1 : 1);
		}
	}

	// Click and drag, like a swipe. A drag that started on a day doesn't
	// also click it.
	function onPointerDown(e) {
		if (inApp() || e.pointerType !== "mouse" || e.button !== 0) return;
		if (e.target.closest?.(`${OWN_GESTURE}, ${TYPING}`)) return;
		const node = e.currentTarget;
		const x0 = e.clientX;
		const y0 = e.clientY;
		let axis = null;
		let prev = { x: x0, t: Date.now() };
		let last = prev;
		const move = (m) => {
			const dx = m.clientX - x0;
			const dy = m.clientY - y0;
			prev = last;
			last = { x: m.clientX, t: Date.now() };
			if (!axis) {
				if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
				axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? "x" : "y";
				if (axis === "x") document.body.classList.add("is-page-dragging");
			}
			if (axis !== "x" || reducedMotion()) return;
			window.getSelection?.()?.removeAllRanges();
			const { canLeft: l, canRight: r } = latest.current;
			const blocked = (dx < 0 && !l) || (dx > 0 && !r);
			slide(node, blocked ? dx / 3 : dx, 0);
		};
		const up = (u) => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			document.body.classList.remove("is-page-dragging");
			if (axis !== "x") return;
			// Swallow the click this drag would otherwise end with.
			const swallow = (c) => {
				c.stopPropagation();
				c.preventDefault();
			};
			window.addEventListener("click", swallow, { capture: true, once: true });
			setTimeout(
				() => window.removeEventListener("click", swallow, { capture: true }),
				0,
			);
			const dx = u.clientX - x0;
			const v =
				((last.x - prev.x) / Math.max(last.t - prev.t, 1)) * Math.sign(dx);
			const isSwipe =
				Math.abs(dx) >= MIN_DISTANCE ||
				(Math.abs(dx) >= FLICK_DISTANCE && v >= FLICK_SPEED);
			const dir = dx < 0 ? -1 : 1;
			const allowed =
				dir < 0 ? latest.current.canLeft : latest.current.canRight;
			if (!isSwipe || !allowed) {
				if (!reducedMotion()) slide(node, 0, SPRING_IN);
				return;
			}
			turn(node, dir);
		};
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", up);
	}

	return {
		ref: el,
		onPointerDown,
		onWheel,
		onTouchStart(e) {
			// Touches in menus (portals, outside this element) don't count either.
			if (
				!e.currentTarget.contains(e.target) ||
				e.target.closest?.(OWN_GESTURE)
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
		// iOS took over the touch (going home, a call): put the page back.
		onTouchCancel(e) {
			if (!start.current) return;
			start.current = null;
			if (!reducedMotion()) slide(e.currentTarget, 0, SPRING_IN);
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
				slide(el, 0, SPRING_IN);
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
					requestAnimationFrame(() => slide(el, 0, SPRING_IN)),
				);
			}, outMs);
		},
	};
}
