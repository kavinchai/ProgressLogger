import { describe, expect, it, afterEach, vi } from "vitest";

const platform = vi.hoisted(() => ({ ios: false }));
vi.mock("../native/platform", () => ({ isIOSApp: () => platform.ios }));

import {
	SPRINGS,
	FALLBACK,
	springCurve,
	springEasing,
	installSpringTokens,
} from "../utils/spring";

const values = (easing) =>
	easing
		.replace(/^linear\(|\)$/g, "")
		.split(",")
		.map((v) => parseFloat(v));

describe("springCurve", () => {
	it("starts at 0 and comes to rest at 1", () => {
		const v = values(springCurve(SPRINGS.standard).easing);
		expect(v[0]).toBe(0);
		expect(v[v.length - 1]).toBe(1);
	});

	it("is a CSS linear() easing", () => {
		expect(springCurve(SPRINGS.snappy).easing).toMatch(/^linear\(0, .*, 1\)$/);
	});

	it("snappy overshoots a touch, the calmer springs barely at all", () => {
		const peak = (s) => Math.max(...values(springCurve(s).easing));
		expect(peak(SPRINGS.snappy)).toBeGreaterThan(1.02);
		expect(peak(SPRINGS.snappy)).toBeLessThan(1.06);
		expect(peak(SPRINGS.standard)).toBeLessThan(1.012);
		expect(peak(SPRINGS.sheet)).toBeLessThan(1.008);
	});

	it("takes about as long as the spring needs to settle", () => {
		expect(springCurve(SPRINGS.snappy).duration).toBeGreaterThan(250);
		expect(springCurve(SPRINGS.snappy).duration).toBeLessThan(400);
		expect(springCurve(SPRINGS.standard).duration).toBeGreaterThan(
			springCurve(SPRINGS.snappy).duration,
		);
		expect(springCurve(SPRINGS.sheet).duration).toBeLessThan(550);
	});

	it("uses the response and damping from Apple's spring model", () => {
		expect(SPRINGS.snappy).toEqual({ response: 0.22, damping: 0.72 });
		expect(SPRINGS.standard).toEqual({ response: 0.35, damping: 0.84 });
		expect(SPRINGS.sheet).toEqual({ response: 0.38, damping: 0.86 });
		expect(SPRINGS.segment).toEqual({ response: 0.28, damping: 0.8 });
	});
});

describe("installSpringTokens", () => {
	afterEach(() => {
		document.documentElement.removeAttribute("style");
		delete window.CSS;
	});

	it("sets a curve and duration per spring when the browser has linear()", () => {
		window.CSS = { supports: vi.fn(() => true) };
		installSpringTokens();
		const style = document.documentElement.style;
		expect(style.getPropertyValue("--spring-snappy")).toMatch(/^linear\(/);
		expect(style.getPropertyValue("--spring-standard-ms")).toMatch(/^\d+ms$/);
		expect(style.getPropertyValue("--spring-sheet")).toMatch(/^linear\(/);
	});

	it("leaves the CSS fallbacks alone on older browsers", () => {
		window.CSS = { supports: vi.fn(() => false) };
		installSpringTokens();
		expect(
			document.documentElement.style.getPropertyValue("--spring-snappy"),
		).toBe("");
	});
});

describe("springEasing", () => {
	afterEach(() => {
		delete window.CSS;
		platform.ios = false;
	});

	it("falls back to a cubic-bezier where linear() isn't supported", () => {
		window.CSS = { supports: () => false };
		expect(springEasing("snappy").easing).toBe(FALLBACK.snappy);
	});

	it("uses the cubic-beziers in the iPhone app, which can't run linear() smoothly", () => {
		window.CSS = { supports: () => true };
		platform.ios = true;
		expect(springEasing("snappy").easing).toBe(FALLBACK.snappy);
		installSpringTokens();
		expect(
			document.documentElement.style.getPropertyValue("--spring-segment"),
		).toBe("");
	});

	it("matches the fallback durations in variables.css", () => {
		expect(springCurve(SPRINGS.snappy).duration).toBe(336);
		expect(springCurve(SPRINGS.standard).duration).toBe(458);
		expect(springCurve(SPRINGS.sheet).duration).toBe(486);
		expect(springCurve(SPRINGS.segment).duration).toBe(385);
	});
});
