import { useEffect, useRef } from "react";
import { isIOSApp } from "../native/platform";

const EDGE = 24; // a swipe back starts this close to the left edge
const LOCK = 10; // moved this far, it's either a swipe back or a scroll
const COMMIT = 0.35; // past this share of the screen it goes back
const FLICK = 0.5; // or flicked right at least this fast (px/ms)

/**
 * iOS swipe back on a detail screen (iPhone app only; Safari on the website
 * has its own). A finger dragged in from the left edge drags the screen with
 * it 1:1; let go past about a third of the way, or with a flick, and the
 * screen slides off and `onBack` runs; otherwise it springs back.
 */
export default function useEdgeSwipeBack(onBack) {
	const latest = useRef(onBack);
	latest.current = onBack;
	const enabled = Boolean(onBack) && isIOSApp();

	useEffect(() => {
		if (!enabled) return;
		let s = null;

		const reset = (el) => {
			el.style.transform = "";
			el.style.transition = "";
			el.style.willChange = "";
			el.style.boxShadow = "";
		};

		function start(e) {
			const t = e.touches[0];
			if (e.touches.length !== 1 || t.clientX > EDGE) return;
			s = {
				x: t.clientX,
				y: t.clientY,
				dx: 0,
				el: null,
				samples: [{ x: t.clientX, t: performance.now() }],
			};
		}

		function move(e) {
			if (!s) return;
			const t = e.touches[0];
			const dx = t.clientX - s.x;
			const dy = t.clientY - s.y;
			if (!s.el) {
				if (Math.abs(dy) > LOCK && Math.abs(dy) > Math.abs(dx)) {
					s = null;
					return;
				}
				if (dx < LOCK) return;
				s.el = document.querySelector(".main-content");
				if (!s.el) {
					s = null;
					return;
				}
				s.el.style.transition = "none";
				s.el.style.willChange = "transform";
				s.el.style.boxShadow = "-10px 0 24px rgba(0, 0, 0, 0.12)";
			}
			if (e.cancelable) e.preventDefault();
			s.dx = Math.max(dx, 0);
			s.samples = [
				...s.samples.slice(-4),
				{ x: t.clientX, t: performance.now() },
			];
			s.el.style.transform = `translateX(${s.dx}px)`;
		}

		function end() {
			const d = s;
			s = null;
			if (!d?.el) return;
			const now = performance.now();
			const recent = d.samples.filter((p) => now - p.t <= 100);
			const first = recent[0];
			const last = d.samples[d.samples.length - 1];
			const dt = first ? last.t - first.t : 0;
			const speed = dt >= 8 ? (last.x - first.x) / dt : 0;
			const width = window.innerWidth;
			const back = d.dx > width * COMMIT || speed >= FLICK;
			const el = d.el;
			const goBack = () => {
				// The screen has already slid away: skip the usual pop slide.
				document.documentElement.dataset.swipedBack = "1";
				latest.current?.();
				delete document.documentElement.dataset.swipedBack;
				requestAnimationFrame(() => reset(el));
			};
			if (typeof el.animate !== "function") {
				reset(el);
				if (back) goBack();
				return;
			}
			const anim = el.animate(
				[
					{ transform: `translateX(${d.dx}px)` },
					{ transform: back ? `translateX(${width}px)` : "translateX(0)" },
				],
				// A plain cubic-bezier, not springEasing(): iOS only runs cubic-bezier
				// animations off the main thread, so a linear() spring stutters.
				{
					duration: 458,
					easing: "cubic-bezier(0.25, 1, 0.3, 1)",
					fill: "forwards",
				},
			);
			anim.finished
				.then(() => {
					if (back) goBack();
					else reset(el);
					anim.cancel();
				})
				.catch(() => reset(el));
		}

		document.addEventListener("touchstart", start, { passive: true });
		document.addEventListener("touchmove", move, { passive: false });
		document.addEventListener("touchend", end);
		document.addEventListener("touchcancel", end);
		return () => {
			document.removeEventListener("touchstart", start);
			document.removeEventListener("touchmove", move);
			document.removeEventListener("touchend", end);
			document.removeEventListener("touchcancel", end);
		};
	}, [enabled]);
}
