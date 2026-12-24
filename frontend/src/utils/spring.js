import { isIOSApp } from "../native/platform";

/**
 * Apple-style springs for CSS and the Web Animations API.
 *
 * A spring is described like SwiftUI's: `response` is roughly how long one
 * swing takes (seconds) and `damping` how quickly it settles (1 = no
 * overshoot). springCurve() samples the spring into a CSS `linear()` easing
 * plus the time it needs to come to rest, so `transition: transform
 * var(--spring-snappy-ms) var(--spring-snappy)` moves like the real thing.
 */
export const SPRINGS = {
	// Buttons, toggles, ticks.
	snappy: { response: 0.22, damping: 0.72 },
	// Ordinary UI and page changes.
	standard: { response: 0.35, damping: 0.84 },
	// Sheets and other big containers.
	sheet: { response: 0.38, damping: 0.86 },
	// The highlight gliding between segments.
	segment: { response: 0.28, damping: 0.8 },
};

// The spring counts as at rest once it's within 0.1% of where it's going.
const REST = Math.log(1000);
const STEPS = 40;

/** { easing: "linear(0, …, 1)", duration: ms } for an underdamped spring. */
export function springCurve({ response, damping }) {
	const w = (2 * Math.PI) / response; // natural frequency
	const decay = damping * w;
	const wd = w * Math.sqrt(1 - damping * damping);
	const seconds = REST / decay;
	const at = (t) =>
		1 -
		Math.exp(-decay * t) * (Math.cos(wd * t) + (decay / wd) * Math.sin(wd * t));
	const points = [];
	for (let i = 0; i <= STEPS; i++) {
		const v = i === 0 ? 0 : i === STEPS ? 1 : at((seconds * i) / STEPS);
		points.push(Number(v.toFixed(4)));
	}
	return {
		easing: `linear(${points.join(", ")})`,
		duration: Math.round(seconds * 1000),
	};
}

// iOS only runs cubic-bezier animations off the main thread: a linear() one
// stutters while the tap that started it is still being drawn. So the iPhone
// app, like browsers without linear(), uses the close cubic-beziers instead.
const runsExactCurves = () =>
	!isIOSApp() &&
	Boolean(window.CSS?.supports?.("transition-timing-function", "linear(0, 1)"));

/**
 * Puts each spring on :root as --spring-<name> (the curve) and
 * --spring-<name>-ms (its duration), or leaves the cubic-beziers from
 * variables.css.
 */
export function installSpringTokens(root = document.documentElement) {
	if (!runsExactCurves()) return;
	for (const [name, spring] of Object.entries(SPRINGS)) {
		const { easing, duration } = springCurve(spring);
		root.style.setProperty(`--spring-${name}`, easing);
		root.style.setProperty(`--spring-${name}-ms`, `${duration}ms`);
	}
}

/** The same curve for element.animate() / inline styles, with a fallback. */
export function springEasing(name) {
	const { easing, duration } = springCurve(SPRINGS[name]);
	return runsExactCurves()
		? { easing, duration }
		: { easing: FALLBACK[name], duration };
}

// Close cubic-bezier shapes (see runsExactCurves).
export const FALLBACK = {
	snappy: "cubic-bezier(0.2, 1.08, 0.4, 1)",
	standard: "cubic-bezier(0.25, 1, 0.3, 1)",
	sheet: "cubic-bezier(0.25, 1, 0.3, 1)",
	segment: "cubic-bezier(0.22, 1.04, 0.36, 1)",
};
