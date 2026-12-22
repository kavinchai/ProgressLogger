import { describe, expect, it } from "vitest";
import { findLiftTypo, weighInTypo } from "../utils/typo";

/** The typo found when `weight` is ticked with `best` lbs logged before. */
function lift(weight, best, unit = "lbs") {
	return findLiftTypo(
		[
			{
				exerciseName: "Squats",
				sets: [
					{ setNumber: 1, weightLbs: String(weight), reps: "5", done: true },
				],
			},
		],
		{
			lastSetsFor: () => [],
			unit,
			workouts: best
				? [{ exerciseSets: [{ exerciseName: "Squats", weightLbs: best }] }]
				: [],
		},
	);
}

describe("findLiftTypo", () => {
	it.each([
		["a new best", 205, 185],
		["a light lift going up", 25, 5],
		["a warm-up far under the best", 45, 315],
		["a first lift", 405, null],
		["a strong lifter's record", 1105, 1050],
	])("lets %s through", (_, weight, best) => {
		expect(lift(weight, best)).toBeNull();
	});

	it("offers the likely weight, or none when it can't tell", () => {
		expect(lift(1850, 185)).toMatchObject({ value: 1850, fix: 185 });
		expect(lift(900, 185)).toMatchObject({ value: 900, fix: null });
		expect(lift(2050, null)).toMatchObject({ usual: null, fix: 205 });
		// 185 lbs is 83.9 kg.
		expect(lift(840, 185, "kg")).toMatchObject({ usual: 83.9, fix: 84 });
	});
});

describe("weighInTypo", () => {
	const weights = [{ logDate: "2026-12-01", weightLbs: 180 }];

	it("questions a weigh-in far from the last one, not a normal change", () => {
		expect(weighInTypo(172, weights, "2026-12-08", "lbs")).toBeNull();
		expect(weighInTypo(1805, weights, "2026-12-08", "lbs")).toMatchObject({
			fix: 180.5,
		});
		// Kilograms typed with the app in lbs.
		expect(weighInTypo(81.6, weights, "2026-12-08", "lbs")).toMatchObject({
			fix: null,
		});
	});

	it("with no weigh-in before, only questions an impossible one", () => {
		expect(weighInTypo(120, [], "2026-12-08", "lbs")).toBeNull();
		expect(weighInTypo(18, [], "2026-12-08", "lbs")).not.toBeNull();
	});
});
