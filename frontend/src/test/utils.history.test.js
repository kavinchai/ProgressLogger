import { describe, expect, it } from "vitest";
import {
	datesBetween,
	summarize,
	weeklyAverages,
	workoutCountsByDate,
	monthWeeks,
	calendarWeeks,
	ringProgress,
} from "../utils/history";

describe("datesBetween", () => {
	it("lists every date inclusive, ascending", () => {
		expect(datesBetween("2026-02-27", "2026-03-02")).toEqual([
			"2026-02-27",
			"2026-02-28",
			"2026-03-01",
			"2026-03-02",
		]);
	});

	it("returns an empty list when start is after end", () => {
		expect(datesBetween("2026-03-02", "2026-03-01")).toEqual([]);
	});
});

describe("summarize", () => {
	it("averages logged values, ignores missing ones and counts workouts", () => {
		const rows = [
			{
				weight: 180,
				calories: 2000,
				protein: 150,
				steps: 8000,
				workout: "Push",
			},
			{
				weight: 178,
				calories: null,
				protein: null,
				steps: 12000,
				workout: null,
			},
			{
				weight: null,
				calories: 3000,
				protein: 170,
				steps: null,
				workout: "Legs",
			},
		];
		expect(summarize(rows)).toEqual({
			weight: 179,
			calories: 2500,
			protein: 160,
			steps: 10000,
			workouts: 2,
		});
	});

	it("returns nulls when nothing was logged", () => {
		expect(
			summarize([
				{
					weight: null,
					calories: null,
					protein: null,
					steps: null,
					workout: null,
				},
			]),
		).toEqual({
			weight: null,
			calories: null,
			protein: null,
			steps: null,
			workouts: 0,
		});
	});
});

describe("weeklyAverages", () => {
	it("groups days into Sunday-start weeks and averages the logged values", () => {
		const rows = [
			{ date: "2026-10-18", calories: 2000 }, // Sun
			{ date: "2026-10-20", calories: 3000 },
			{ date: "2026-10-24", calories: null }, // Sat, not logged
			{ date: "2026-10-25", calories: 2500 }, // next Sun
		];
		expect(weeklyAverages(rows, "calories")).toEqual([
			{ weekStart: "2026-10-18", value: 2500 },
			{ weekStart: "2026-10-25", value: 2500 },
		]);
	});

	it("keeps a week with no logged values as null so gaps stay visible", () => {
		const rows = [
			{ date: "2026-10-11", calories: null },
			{ date: "2026-10-18", calories: 2000 },
		];
		expect(weeklyAverages(rows, "calories")).toEqual([
			{ weekStart: "2026-10-11", value: null },
			{ weekStart: "2026-10-18", value: 2000 },
		]);
	});
});

describe("workoutCountsByDate", () => {
	it("counts sessions per date", () => {
		const counts = workoutCountsByDate([
			{ sessionDate: "2026-10-20" },
			{ sessionDate: "2026-10-20" },
			{ sessionDate: "2026-10-21" },
		]);
		expect(counts.get("2026-10-20")).toBe(2);
		expect(counts.get("2026-10-21")).toBe(1);
		expect(counts.get("2026-10-22")).toBeUndefined();
	});
});

describe("monthWeeks", () => {
	it("lists the Sunday-start weeks that cover the month", () => {
		const weeks = monthWeeks("2026-04");
		expect(weeks).toHaveLength(5);
		expect(weeks[0]).toEqual([
			"2026-03-29",
			"2026-03-30",
			"2026-03-31",
			"2026-04-01",
			"2026-04-02",
			"2026-04-03",
			"2026-04-04",
		]);
		expect(weeks[4][6]).toBe("2026-05-02");
	});

	it("uses six weeks when the month needs them", () => {
		// August 2026 starts on a Saturday and ends on a Monday.
		expect(monthWeeks("2026-08")).toHaveLength(6);
	});
});

describe("calendarWeeks", () => {
	it("always gives six weeks, adding the following weeks when needed", () => {
		const april = calendarWeeks("2026-04");
		expect(april).toHaveLength(6);
		expect(april[5][0]).toBe("2026-05-03");
		expect(april[5][6]).toBe("2026-05-09");
		expect(calendarWeeks("2026-08")).toEqual(monthWeeks("2026-08"));
		const feb = calendarWeeks("2026-02");
		expect(feb).toHaveLength(6);
		expect(feb[5][6]).toBe("2026-03-14");
	});
});

describe("ringProgress", () => {
	it("is the share of the goal, capped at 1", () => {
		expect(ringProgress(900, 1800)).toBe(0.5);
		expect(ringProgress(2500, 1800)).toBe(1);
	});

	it("is null with nothing logged or no goal", () => {
		expect(ringProgress(null, 1800)).toBeNull();
		expect(ringProgress(500, 0)).toBeNull();
	});
});
