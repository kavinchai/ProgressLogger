import { describe, expect, it } from "vitest";
import {
	bodyWeightOn,
	exercisesToForm,
	exercisesToPayload,
	groupByExercise,
	lastTimeSets,
	setRows,
	sevenDayAverage,
	weightLabel,
} from "../utils/workout";
import { toDisplay } from "../hooks/useWeightUnit";

const workouts = [
	{
		id: 1,
		sessionDate: "2026-12-01",
		exerciseSets: [
			{ exerciseName: "Bench Press", setNumber: 2, reps: 5, weightLbs: 180 },
			{ exerciseName: "Bench Press", setNumber: 1, reps: 5, weightLbs: 180 },
		],
	},
	{
		id: 2,
		sessionDate: "2026-12-04",
		exerciseSets: [
			{ exerciseName: "bench press", setNumber: 1, reps: 5, weightLbs: 185 },
			{ exerciseName: "bench press", setNumber: 2, reps: 4, weightLbs: 185 },
			{
				exerciseName: "Pull-ups",
				setNumber: 1,
				reps: 8,
				weightLbs: 172,
				bodyweight: true,
				addedWeightLbs: null,
			},
		],
	},
	{
		id: 3,
		sessionDate: "2026-12-08",
		exerciseSets: [
			{ exerciseName: "Bench Press", setNumber: 1, reps: 6, weightLbs: 190 },
		],
	},
];

describe("lastTimeSets", () => {
	it("is the latest earlier session with that exercise, any capitals, in set order", () => {
		const sets = lastTimeSets(workouts, "Bench Press", "2026-12-07");
		expect(sets.map((s) => [s.setNumber, s.weightLbs])).toEqual([
			[1, 185],
			[2, 185],
		]);
	});

	it("skips the session being edited", () => {
		const sets = lastTimeSets(workouts, "Bench Press", "2026-12-08", 3);
		expect(sets[0].weightLbs).toBe(185);
	});

	it("is empty for an exercise never done before", () => {
		expect(lastTimeSets(workouts, "Squat", "2026-12-08")).toEqual([]);
		expect(lastTimeSets(null, "Squat", "2026-12-08")).toEqual([]);
	});
});

describe("bodyWeightOn", () => {
	const weights = [
		{ logDate: "2026-11-30", weightLbs: 174 },
		{ logDate: "2026-12-08", weightLbs: 172 },
		{ logDate: "2026-12-05", weightLbs: "173.4" },
	];

	it("is the weigh-in on that day, or the latest one before it", () => {
		expect(bodyWeightOn(weights, "2026-12-08")).toEqual({
			weightLbs: 172,
			logDate: "2026-12-08",
		});
		expect(bodyWeightOn(weights, "2026-12-07")).toEqual({
			weightLbs: 173.4,
			logDate: "2026-12-05",
		});
		expect(bodyWeightOn(weights, "2026-12-01").logDate).toBe("2026-11-30");
	});

	it("is null before the first weigh-in or with none", () => {
		expect(bodyWeightOn(weights, "2026-11-01")).toBeNull();
		expect(bodyWeightOn([], "2026-12-08")).toBeNull();
		expect(bodyWeightOn(undefined, "2026-12-08")).toBeNull();
	});
});

describe("sevenDayAverage", () => {
	it("averages every weigh-in from today and the 6 days before", () => {
		const weights = [
			{ logDate: "2026-12-01", weightLbs: 190 }, // 7 days back: left out
			{ logDate: "2026-12-02", weightLbs: 173 },
			{ logDate: "2026-12-05", weightLbs: 172 },
			{ logDate: "2026-12-08", weightLbs: 171 },
		];
		expect(sevenDayAverage(weights, "2026-12-08")).toEqual({
			averageLbs: 172,
			count: 3,
			from: "2026-12-02",
			to: "2026-12-08",
		});
	});

	it("is the one weigh-in when there is only one in those days", () => {
		const weights = [
			{ logDate: "2026-11-20", weightLbs: 180 },
			{ logDate: "2026-12-08", weightLbs: 172 },
		];
		expect(sevenDayAverage(weights, "2026-12-08")).toMatchObject({
			averageLbs: 172,
			count: 1,
		});
	});

	it("is null when nothing was logged in those days, never an older weight", () => {
		expect(
			sevenDayAverage(
				[{ logDate: "2026-11-20", weightLbs: 180 }],
				"2026-12-08",
			),
		).toBeNull();
		expect(sevenDayAverage([], "2026-12-08")).toBeNull();
	});

	it("ignores weigh-ins dated after today", () => {
		expect(
			sevenDayAverage(
				[{ logDate: "2026-12-09", weightLbs: 180 }],
				"2026-12-08",
			),
		).toBeNull();
	});
});

describe("setRows", () => {
	const last = [
		{ setNumber: 1, reps: 5, weightLbs: 185 },
		{ setNumber: 2, reps: 4, weightLbs: 185 },
	];

	it("shows as many rows as last time, each with last time's numbers as the ghost", () => {
		const rows = setRows({ exerciseName: "Bench", sets: [] }, last, "lbs");
		expect(rows).toHaveLength(2);
		expect(rows[1].ghost).toEqual({ weightLbs: "185", reps: "4", added: "" });
		expect(rows[1].ticked).toBe(false);
	});

	it("a row past last time's sets copies the row above as its ghost", () => {
		const rows = setRows(
			{
				exerciseName: "Bench",
				sets: [
					{ setNumber: 1, reps: "", weightLbs: "", done: true },
					{ setNumber: 2, reps: "6", weightLbs: "190", done: true },
					{ setNumber: 3, reps: "", weightLbs: "" },
				],
			},
			last,
			"lbs",
		);
		expect(rows[2].ghost).toEqual({ weightLbs: "190", reps: "6", added: "" });
		expect(rows[0].value).toEqual({ weightLbs: "185", reps: "5", added: "" });
		expect(rows[0].ticked).toBe(true);
	});

	it("a set with something typed in counts as ticked", () => {
		const rows = setRows(
			{
				exerciseName: "Bench",
				sets: [{ setNumber: 1, reps: "8", weightLbs: "" }],
			},
			[],
			"lbs",
		);
		expect(rows[0].ticked).toBe(true);
	});

	it("shows last time in kg when the unit is kg", () => {
		const rows = setRows({ exerciseName: "Bench", sets: [] }, last, "kg");
		expect(rows[0].ghost.weightLbs).toBe(String(toDisplay(185, "kg")));
	});
});

describe("exercisesToPayload with ticks, ghosts and bodyweight", () => {
	const last = [
		{ setNumber: 1, reps: 5, weightLbs: 185 },
		{ setNumber: 2, reps: 4, weightLbs: 185 },
	];

	it("saves only ticked sets, using last time's numbers where nothing was typed", () => {
		const payload = exercisesToPayload(
			[
				{
					exerciseName: "Bench Press",
					sets: [
						{ setNumber: 1, reps: "", weightLbs: "", done: true },
						{ setNumber: 2, reps: "", weightLbs: "190", done: false },
					],
				},
			],
			"lbs",
			{ lastSetsFor: () => last },
		);
		expect(payload).toEqual([
			{
				exerciseName: "Bench Press",
				sets: [{ setNumber: 1, reps: 5, weightLbs: 185 }],
			},
		]);
	});

	it("drops an exercise with nothing ticked", () => {
		expect(
			exercisesToPayload(
				[
					{
						exerciseName: "Bench Press",
						sets: [{ setNumber: 1, reps: "", weightLbs: "" }],
					},
				],
				"lbs",
				{ lastSetsFor: () => last },
			),
		).toEqual([]);
	});

	it("a bodyweight set saves body weight plus extra, marked as bodyweight", () => {
		const payload = exercisesToPayload(
			[
				{
					exerciseName: "Dips",
					bodyweight: true,
					sets: [
						{ setNumber: 1, reps: "8", weightLbs: "", added: "25", done: true },
						// "Body Weight" with no extra is saved as 0, so it doesn't copy set 1's extra.
						{ setNumber: 2, reps: "10", weightLbs: "", added: "0", done: true },
					],
				},
			],
			"lbs",
			{ bodyWeightLbs: 172 },
		);
		expect(payload[0].sets).toEqual([
			{
				setNumber: 1,
				reps: 8,
				weightLbs: 197,
				bodyweight: true,
				addedWeightLbs: 25,
			},
			{
				setNumber: 2,
				reps: 10,
				weightLbs: 172,
				bodyweight: true,
				addedWeightLbs: null,
			},
		]);
	});

	it("a bodyweight set with no weigh-in saves just the extra", () => {
		const payload = exercisesToPayload(
			[
				{
					exerciseName: "Pull-ups",
					bodyweight: true,
					sets: [{ setNumber: 1, reps: "8", weightLbs: "", done: true }],
				},
			],
			"lbs",
			{ bodyWeightLbs: null },
		);
		expect(payload[0].sets[0]).toMatchObject({
			weightLbs: 0,
			bodyweight: true,
		});
	});

	it("an exercise follows last time's bodyweight choice until changed", () => {
		const payload = exercisesToPayload(
			[
				{
					exerciseName: "Pull-ups",
					sets: [{ setNumber: 1, reps: "", weightLbs: "", done: true }],
				},
			],
			"lbs",
			{
				lastSetsFor: () => [
					{
						setNumber: 1,
						reps: 8,
						weightLbs: 170,
						bodyweight: true,
						addedWeightLbs: null,
					},
				],
				bodyWeightLbs: 172,
			},
		);
		expect(payload[0].sets[0]).toEqual({
			setNumber: 1,
			reps: 8,
			weightLbs: 172,
			bodyweight: true,
			addedWeightLbs: null,
		});
	});
});

describe("bodyweight sets in the form and on the day card", () => {
	it("loads a saved bodyweight exercise into the form with its extra", () => {
		const form = exercisesToForm([
			{
				exerciseName: "Dips",
				sets: [
					{
						setNumber: 1,
						reps: 8,
						weightLbs: 197,
						bodyweight: true,
						addedWeightLbs: 25,
					},
				],
			},
		]);
		expect(form[0].bodyweight).toBe(true);
		expect(form[0].sets[0]).toMatchObject({ reps: "8", added: "25" });
	});

	it("groups bodyweight sets by their extra, not their total weight", () => {
		const groups = groupByExercise([
			{
				id: 1,
				exerciseName: "Pull-ups",
				setNumber: 1,
				reps: 8,
				weightLbs: 172,
				bodyweight: true,
			},
			{
				id: 2,
				exerciseName: "Pull-ups",
				setNumber: 2,
				reps: 6,
				weightLbs: 172.4,
				bodyweight: true,
			},
			{
				id: 3,
				exerciseName: "Dips",
				setNumber: 1,
				reps: 8,
				weightLbs: 197,
				bodyweight: true,
				addedWeightLbs: 25,
			},
		]);
		const pullUps = groups.find((g) => g.name === "Pull-ups");
		expect(pullUps.sets).toHaveLength(2);
		expect(pullUps.bodyweight).toBe(true);
		expect(weightLabel(pullUps, "lbs", (v) => v)).toBe("BW");
		const dips = groups.find((g) => g.name === "Dips");
		expect(weightLabel(dips, "lbs", (v) => v)).toBe("BW + 25 lbs");
	});

	it("labels a regular lift with its weight", () => {
		const [bench] = groupByExercise([
			{ id: 1, exerciseName: "Bench", setNumber: 1, reps: 5, weightLbs: 185 },
		]);
		expect(weightLabel(bench, "lbs", (v) => v)).toBe("185 lbs");
	});
});

describe("exercisesToPayload — deleted sets", () => {
	it("leaves out a deleted set, even a ticked one, and renumbers", () => {
		const out = exercisesToPayload([
			{
				exerciseName: "Bench Press",
				sets: [
					{
						setNumber: 1,
						reps: "5",
						weightLbs: "185",
						done: true,
						removed: true,
					},
					{ setNumber: 2, reps: "4", weightLbs: "185", done: true },
				],
			},
		]);
		expect(out[0].sets).toEqual([{ setNumber: 1, reps: 4, weightLbs: 185 }]);
	});
});
