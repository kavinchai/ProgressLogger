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

describe("runs, walks and timed holds", () => {
	it("re-saving a logged hold or run keeps a blank weight or time blank, not the set above's", () => {
		const form = exercisesToForm([
			{
				exerciseName: "Plank",
				sets: [
					{ setNumber: 1, durationSeconds: 90, addedWeightLbs: 25 },
					{ setNumber: 2, durationSeconds: 60, addedWeightLbs: null },
				],
			},
			{
				exerciseName: "Run",
				sets: [
					{ setNumber: 1, distanceMeters: 1609.3, durationSeconds: 480 },
					{ setNumber: 2, distanceMeters: 1609.3, durationSeconds: null },
				],
			},
		]);
		const [plank, run] = exercisesToPayload(form);
		expect(plank.sets.map((s) => s.addedWeightLbs)).toEqual([25, null]);
		expect(run.sets.map((s) => s.durationSeconds)).toEqual([480, null]);
	});

	const LAST_PLANK = [
		{
			setNumber: 1,
			reps: 0,
			weightLbs: 25,
			durationSeconds: 60,
			addedWeightLbs: 25,
		},
		{ setNumber: 2, reps: 0, weightLbs: 0, durationSeconds: 45 },
	];
	const LAST_RUN = [
		{
			setNumber: 1,
			reps: 0,
			weightLbs: 0,
			distanceMeters: 4828,
			durationSeconds: 1664,
		},
	];

	it("a hold's rows show last time's time and weight as the ghost", () => {
		const rows = setRows({ exerciseName: "Plank", sets: [] }, LAST_PLANK);
		expect(rows[0].value).toMatchObject({ time: "100", added: "25" });
		expect(rows[1].value).toMatchObject({ time: "45", added: "" });
	});

	it("saves a ticked hold as its time, with added weight only when switched on", () => {
		const ex = {
			exerciseName: "Plank",
			sets: [{ setNumber: 1, time: "50", added: "25", done: true }],
		};
		const [on] = exercisesToPayload([{ ...ex, addedWeight: true }], "lbs", {
			lastSetsFor: () => LAST_PLANK,
		});
		expect(on.sets[0]).toEqual({
			setNumber: 1,
			reps: 0,
			weightLbs: 0,
			durationSeconds: 50,
			addedWeightLbs: 25,
		});
		const [off] = exercisesToPayload([{ ...ex, addedWeight: false }], "lbs", {
			lastSetsFor: () => LAST_PLANK,
		});
		expect(off.sets[0].addedWeightLbs).toBeNull();
	});

	it("saves a run's distance in meters and its time; time can be left out", () => {
		const [run, walk] = exercisesToPayload(
			[
				{
					exerciseName: "Run",
					sets: [{ setNumber: 1, distance: "3", time: "2744", done: true }],
				},
				{
					exerciseName: "Walk",
					sets: [{ setNumber: 1, distance: "1", time: "", done: true }],
				},
			],
			"lbs",
			{ lastSetsFor: () => [] },
		);
		expect(run.sets).toEqual([
			{
				setNumber: 1,
				reps: 0,
				weightLbs: 0,
				distanceMeters: 4828,
				durationSeconds: 1664,
			},
		]);
		expect(walk.sets[0]).toMatchObject({
			distanceMeters: 1609.3,
			durationSeconds: null,
		});
		const ghost = setRows({ exerciseName: "Run", sets: [] }, LAST_RUN, "kg");
		expect(ghost[0].value).toMatchObject({ distance: "4.83", time: "2744" });
	});

	it("loads a saved run or hold back into the form as its kind", () => {
		const [run, plank] = exercisesToForm([
			{ exerciseName: "Run", sets: LAST_RUN },
			{ exerciseName: "Plank", sets: LAST_PLANK },
		]);
		expect(run).toMatchObject({
			kind: "distance",
			sets: [{ setNumber: 1, distance: "3", time: "2744" }],
		});
		expect(plank).toMatchObject({
			kind: "time",
			addedWeight: true,
			sets: [
				{ time: "100", added: "25" },
				{ time: "45", added: "" },
			],
		});
	});

	it("groups a day's run or hold under its name alone", () => {
		const groups = groupByExercise([
			{
				exerciseName: "Plank",
				setNumber: 2,
				reps: 0,
				weightLbs: 0,
				durationSeconds: 45,
			},
			{
				exerciseName: "Plank",
				setNumber: 1,
				reps: 0,
				weightLbs: 25,
				durationSeconds: 60,
				addedWeightLbs: 25,
			},
		]);
		expect(groups).toHaveLength(1);
		expect(groups[0]).toMatchObject({ name: "Plank", kind: "time" });
		expect(groups[0].sets.map((s) => s.setNumber)).toEqual([1, 2]);
	});
});

describe("incline walks", () => {
	const save = (sets, last = [], unit = "lbs") =>
		exercisesToPayload([{ exerciseName: "Incline Walk", sets }], unit, {
			lastSetsFor: () => last,
		})[0].sets;

	it("saves the incline, and the distance from time and speed", () => {
		const typed = { setNumber: 1, time: "3000", incline: "12.5", speed: "3" };
		expect(save([{ ...typed, done: true }])).toEqual([
			{
				setNumber: 1,
				reps: 0,
				weightLbs: 0,
				distanceMeters: 2414,
				durationSeconds: 1800,
				inclinePercent: 12.5,
			},
		]);
		expect(
			save([{ ...typed, speed: "5", done: true }], [], "kg")[0].distanceMeters,
		).toBe(2500);
	});

	it("re-saving a logged walk changes nothing, even one whose speed isn't round", () => {
		const sets = [
			{ setNumber: 1, distanceMeters: 2414, durationSeconds: 1800 },
			{
				setNumber: 2,
				distanceMeters: 1931.2,
				durationSeconds: 1500,
				inclinePercent: 12,
			},
			{ setNumber: 3, distanceMeters: 1609.3, durationSeconds: null },
			// 2.75 mph, then a walk saved with no distance at all.
			{ setNumber: 4, distanceMeters: 1844, durationSeconds: 1500 },
			{ setNumber: 5, distanceMeters: null, durationSeconds: 1200 },
		];
		const [form] = exercisesToForm([{ exerciseName: "Incline Walk", sets }]);
		expect(save(form.sets)).toMatchObject([
			{ ...sets[0], inclinePercent: null },
			sets[1],
			sets[2],
			sets[3],
			sets[4],
		]);
	});

	it("a walk last logged with only a time still logs incline and speed", () => {
		const last = [{ setNumber: 1, durationSeconds: 1800, inclinePercent: 12 }];
		const timed = { exerciseName: "Incline Walk", sets: last };
		expect(exercisesToForm([timed])[0].kind).toBe("distance");
		expect(
			save([{ setNumber: 1, time: "3000", speed: "3", done: true }], last)[0],
		).toMatchObject({ distanceMeters: 2414, inclinePercent: 12 });
	});

	it("keeps the distance when the walk is renamed to one without an incline", () => {
		const [walk] = exercisesToPayload([
			{
				exerciseName: "Walk",
				sets: [{ setNumber: 1, time: "3000", speed: "3", done: true }],
			},
		]);
		expect(walk.sets[0].distanceMeters).toBe(2414);
	});

	it("logging last time's walk as it was saves the same numbers", () => {
		const last = [
			{
				setNumber: 1,
				distanceMeters: 2011.7,
				durationSeconds: 1500,
				inclinePercent: 12,
			},
		];
		expect(save([{ setNumber: 1, done: true }], last)).toMatchObject(last);
	});
});

describe("lbs weights logged or edited while the app shows kg", () => {
	const last = [
		{ setNumber: 1, reps: 12, weightLbs: 17.5 },
		{
			setNumber: 2,
			reps: 12,
			weightLbs: 187.5,
			bodyweight: true,
			addedWeightLbs: 17.5,
		},
	];

	it("ticking last time's set, or re-saving a logged one, keeps the exact lbs", () => {
		const [ticked] = exercisesToPayload(
			[{ exerciseName: "Curls", sets: [{ setNumber: 1, done: true }] }],
			"kg",
			{ lastSetsFor: () => [last[0]] },
		);
		expect(ticked.sets[0].weightLbs).toBe(17.5);
		const saved = exercisesToPayload(
			exercisesToForm(
				[
					{ exerciseName: "Curls", sets: [last[0]] },
					{ exerciseName: "Dips", sets: [last[1]] },
				],
				"kg",
			),
			"kg",
		);
		expect(saved[0].sets[0].weightLbs).toBe(17.5);
		expect(saved[1].sets[0].addedWeightLbs).toBe(17.5);
	});

	it("matching an older session's weight saves that weight, not 0.1 lbs over it", () => {
		const [ex] = exercisesToPayload(
			[
				{
					exerciseName: "Squat",
					sets: [{ setNumber: 1, reps: "5", weightLbs: "102.1", done: true }],
				},
			],
			"kg",
			{
				workouts: [
					{ exerciseSets: [{ exerciseName: "Squat", weightLbs: 225 }] },
				],
			},
		);
		expect(ex.sets[0].weightLbs).toBe(225);
	});
});
