import { describe, expect, it } from "vitest";
import { niceTicks, timeTicks } from "../utils/chartTicks";

describe("niceTicks", () => {
	it("steps by round numbers around a flat line", () => {
		expect(niceTicks(180, 190)).toEqual([180, 185, 190]);
	});

	it("widens to the next round step on both ends", () => {
		expect(niceTicks(127, 163)).toEqual([120, 130, 140, 150, 160, 170]);
	});

	it("uses hundreds for big spreads", () => {
		expect(niceTicks(95, 310)).toEqual([0, 100, 200, 300, 400]);
	});

	it("handles small rep counts", () => {
		expect(niceTicks(8.5, 13.5)).toEqual([8, 10, 12, 14]);
	});
});

describe("timeTicks", () => {
	const day = (iso) => Date.parse(`${iso}T12:00:00`);

	it("gives about four dates from first to last, spaced by time", () => {
		const t = timeTicks(day("2026-01-01"), day("2026-01-31"));
		expect(t).toHaveLength(4);
		expect(t[0]).toBe(day("2026-01-01"));
		expect(t[3]).toBe(day("2026-01-31"));
		expect(t[1] - t[0]).toBe(t[2] - t[1]);
	});

	it("a single day is one tick", () => {
		expect(timeTicks(day("2026-01-01"), day("2026-01-01"))).toEqual([
			day("2026-01-01"),
		]);
	});
});
