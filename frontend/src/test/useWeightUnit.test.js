import { describe, it, expect } from "vitest";
import { toDisplay, fromDisplay } from "../hooks/useWeightUnit";

describe("toDisplay", () => {
	it("returns lbs unchanged when unit is lbs", () => {
		expect(toDisplay(185, "lbs")).toBe(185);
	});

	it("converts lbs to kg rounded to 1 decimal", () => {
		expect(toDisplay(185, "kg")).toBe(83.9);
	});

	it("returns null for null input", () => {
		expect(toDisplay(null, "kg")).toBeNull();
		expect(toDisplay(null, "lbs")).toBeNull();
	});

	it("converts 0 correctly", () => {
		expect(toDisplay(0, "kg")).toBe(0);
	});
});

describe("fromDisplay", () => {
	it("returns value unchanged when unit is lbs", () => {
		expect(fromDisplay("185", "lbs")).toBe(185);
	});

	it("converts kg to lbs rounded to 2 decimals", () => {
		expect(fromDisplay("83.91", "kg")).toBe(184.99);
	});

	it("returns NaN for non-numeric input", () => {
		expect(fromDisplay("", "lbs")).toBeNaN();
		expect(fromDisplay("abc", "kg")).toBeNaN();
	});

	it("round-trips correctly: toDisplay then fromDisplay", () => {
		const original = 225;
		const displayed = toDisplay(original, "kg");
		const back = fromDisplay(String(displayed), "kg");
		// within 0.5 lbs due to rounding
		expect(Math.abs(back - original)).toBeLessThan(0.5);
	});
});

describe("weights in kg", () => {
	it("shows a weight logged in lbs with one decimal", () => {
		expect(toDisplay(45, "kg")).toBe(20.4);
		expect(toDisplay(17.5, "kg")).toBe(7.9);
		expect(toDisplay(70, "kg")).toBe(31.8);
		expect(toDisplay(171.4, "kg")).toBe(77.7);
	});

	it("shows every weight typed in kg back as typed, in quarter and tenth steps", () => {
		const changed = [];
		for (let i = 1; i <= 4000; i++)
			for (const kg of [i / 10, i / 4])
				if (toDisplay(fromDisplay(String(kg), "kg"), "kg") !== kg)
					changed.push(kg);
		expect(changed).toEqual([]);
	});

	it("a shown weight that wasn't changed keeps its exact lbs", () => {
		expect(fromDisplay("7.9", "kg", [45, 17.5])).toBe(17.5);
		expect(fromDisplay("8", "kg", [45, 17.5])).toBe(17.6);
	});
});
