import { springEasing } from "./spring";

/**
 * Press-in feedback for every control, like UIKit. The moment a control is
 * touched it's marked `data-pressed` and, on the snappy spring, buttons
 * shrink to 0.96 and dim to 0.85 (cards to 0.97); list rows instead go grey
 * (CSS in components/ios/ios.css). On release it springs back from wherever
 * it got to, so a press can be reversed mid-way.
 *
 * Sliding the finger off (past a little slop) lets go and the tap doesn't
 * fire; sliding back on presses again. A scroll (pointercancel) or dragging
 * the page or row the control sits on also lets go.
 */
const PRESSABLE =
	'button, [role="button"], [role="switch"], [role="menuitem"], [role="menuitemradio"], [role="tab"], a[href], summary, label.btn';
// How far outside its edge a finger can stray and still be on the control.
const SLOP = 24;
// Controls inside something that drags (pages, swipe rows) let go once it moves.
const DRAGS = ".ios-swipe, .swipe-row";
const DRAG_START = 10;
// Touches wait this long before pressing, so a scroll doesn't flash rows.
const TOUCH_DELAY = 60;
// A quick tap still shows the press for this long before springing back.
const TAP_SHOW = 90;
// List rows go grey instead of shrinking; tab bar links dip their icon and
// switches stretch their knob instead (CSS).
const ROWS =
	".ios-row--button, .lift-row, .ios-menu-item, .status-add-row, .status-add-chip, .swipe-row-main, .sc-row-button, .sc-cell, .settings-row-button, .sidebar a, .wbm-add-set, .bottom-tab-link";
// Tappable cards shrink a little less than buttons.
const CARDS =
	".achievements-entry, .volume-card, .lb-stand, .hcal-card, .badge-cell";

const reducedMotion = () =>
	window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Springs `el` into (or out of) its pressed look, starting from where it is now.
function animate(el, on) {
	if (!el.animate || el.matches(ROWS) || el.matches('[role="switch"]')) return;
	const now = getComputedStyle(el);
	const from = {
		scale: now.scale === "none" ? "1" : now.scale,
		opacity: now.opacity,
	};
	const scale = reducedMotion() ? 1 : el.matches(CARDS) ? 0.97 : 0.96;
	const to = on
		? { scale: String(scale), opacity: "0.85" }
		: { scale: "1", opacity: "1" };
	el._press?.cancel();
	const { easing, duration } = springEasing("snappy");
	const anim = el.animate([from, to], { duration, easing, fill: "forwards" });
	el._press = anim;
	if (!on) {
		anim.onfinish = () => {
			anim.cancel();
			if (el._press === anim) el._press = null;
		};
	}
}

export function installPressEffects(doc = document) {
	let press = null;
	let tapEnd = null;

	function set(on) {
		if (!press) return;
		press.on = on;
		press.el.toggleAttribute("data-pressed", on);
		animate(press.el, on);
	}

	function release() {
		if (!press) return;
		clearTimeout(press.timer);
		set(false);
		press = null;
	}

	function onDown(e) {
		if (e.button !== 0) return;
		const el = e.target.closest?.(PRESSABLE);
		if (!el || el.disabled || el.getAttribute("aria-disabled") === "true")
			return;
		release();
		// A second tap before the last one finished showing takes over.
		clearTimeout(tapEnd);
		tapEnd = null;
		press = {
			el,
			x: e.clientX,
			y: e.clientY,
			on: false,
			off: false,
			timer: null,
		};
		if (e.pointerType === "touch") {
			press.timer = setTimeout(() => set(true), TOUCH_DELAY);
		} else {
			set(true);
		}
	}

	function onMove(e) {
		if (!press) return;
		if (
			press.el.closest(DRAGS) &&
			Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_START
		) {
			release();
			return;
		}
		const r = press.el.getBoundingClientRect();
		const inside =
			e.clientX >= r.left - SLOP &&
			e.clientX <= r.right + SLOP &&
			e.clientY >= r.top - SLOP &&
			e.clientY <= r.bottom + SLOP;
		clearTimeout(press.timer);
		press.off = !inside;
		if (inside !== press.on) set(inside);
	}

	function onUp() {
		if (!press) return;
		const { el, off } = press;
		if (off) {
			// Lifted off the control: swallow the click this release would send.
			const swallow = (c) => {
				if (el.contains(c.target) || c.target.contains?.(el)) {
					c.stopPropagation();
					c.preventDefault();
				}
			};
			doc.addEventListener("click", swallow, { capture: true, once: true });
			setTimeout(
				() => doc.removeEventListener("click", swallow, { capture: true }),
				0,
			);
		} else if (!press.on) {
			// A quick tap beat the touch delay: show the press, then spring back.
			set(true);
			const shown = press;
			press = null;
			clearTimeout(shown.timer);
			tapEnd = setTimeout(() => {
				tapEnd = null;
				shown.el.removeAttribute("data-pressed");
				animate(shown.el, false);
			}, TAP_SHOW);
			return;
		}
		release();
	}

	doc.addEventListener("pointerdown", onDown, true);
	window.addEventListener("pointermove", onMove, true);
	window.addEventListener("pointerup", onUp, true);
	window.addEventListener("pointercancel", release, true);
	return () => {
		release();
		doc.removeEventListener("pointerdown", onDown, true);
		window.removeEventListener("pointermove", onMove, true);
		window.removeEventListener("pointerup", onUp, true);
		window.removeEventListener("pointercancel", release, true);
	};
}
