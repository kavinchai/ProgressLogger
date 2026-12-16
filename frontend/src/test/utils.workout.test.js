import { describe, expect, it } from "vitest";
import {
	activityRow,
	groupByExercise,
	exerciseSummary,
	canonicalExerciseName,
	emptySet,
	emptyExercise,
	exercisesToForm,
	exercisesToPayload,
	setsForExercise,
	prGroups,
} from "../utils/workout";

describe("canonicalExerciseName", () => {
	it('maps "Lat raises" to "Lateral Raises"', () => {
		expect(canonicalExerciseName("Lat raises")).toBe("Lateral Raises");
	});

	it("is case-insensitive on lookup", () => {
		expect(canonicalExerciseName("LAT RAISES")).toBe("Lateral Raises");
		expect(canonicalExerciseName("lat raises")).toBe("Lateral Raises");
	});

	it('also maps the singular "Lat raise"', () => {
		expect(canonicalExerciseName("Lat raise")).toBe("Lateral Raises");
	});

	it("returns the input unchanged for non-aliased names", () => {
		expect(canonicalExerciseName("Bench Press")).toBe("Bench Press");
	});

	it("returns null/undefined inputs unchanged", () => {
		expect(canonicalExerciseName(null)).toBe(null);
		expect(canonicalExerciseName(undefined)).toBe(undefined);
	});
});

describe("groupByExercise", () => {
	it("returns empty array for empty input", () => {
		expect(groupByExercise([])).toEqual([]);
	});

	it("returns empty array for null/undefined input", () => {
		expect(groupByExercise(null)).toEqual([]);
		expect(groupByExercise(undefined)).toEqual([]);
	});

	it("groups sets by exercise name and weight", () => {
		const sets = [
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 1, reps: 8 },
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 2, reps: 8 },
		];
		const result = groupByExercise(sets);
		expect(result).toHaveLength(1);
		expect(result[0].name).toBe("Bench Press");
		expect(result[0].weight).toBe(135);
		expect(result[0].sets).toHaveLength(2);
	});

	it('canonicalizes "Lat raises" so it merges with "Lateral Raises"', () => {
		const sets = [
			{ exerciseName: "Lat raises", weightLbs: "20", setNumber: 1, reps: 12 },
			{
				exerciseName: "Lateral Raises",
				weightLbs: "20",
				setNumber: 2,
				reps: 10,
			},
		];
		const result = groupByExercise(sets);
		expect(result).toHaveLength(1);
		expect(result[0].name).toBe("Lateral Raises");
		expect(result[0].sets).toHaveLength(2);
	});

	it("creates separate groups for same exercise at different weights", () => {
		const sets = [
			{ exerciseName: "Squat", weightLbs: "185", setNumber: 1, reps: 5 },
			{ exerciseName: "Squat", weightLbs: "225", setNumber: 1, reps: 5 },
		];
		const result = groupByExercise(sets);
		expect(result).toHaveLength(2);
		expect(result[0].weight).toBe(225); // higher weight first within same name
		expect(result[1].weight).toBe(185);
	});

	it("sorts groups alphabetically by exercise name", () => {
		const sets = [
			{ exerciseName: "Squat", weightLbs: "225", setNumber: 1, reps: 5 },
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 1, reps: 8 },
			{ exerciseName: "Deadlift", weightLbs: "315", setNumber: 1, reps: 3 },
		];
		const result = groupByExercise(sets);
		expect(result.map((g) => g.name)).toEqual([
			"Bench Press",
			"Deadlift",
			"Squat",
		]);
	});

	it("sorts sets within a group by setNumber", () => {
		const sets = [
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 3, reps: 6 },
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 1, reps: 8 },
			{ exerciseName: "Bench Press", weightLbs: "135", setNumber: 2, reps: 7 },
		];
		const result = groupByExercise(sets);
		expect(result[0].sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
	});

	it("parses weightLbs string to float", () => {
		const sets = [
			{ exerciseName: "OHP", weightLbs: "95.5", setNumber: 1, reps: 10 },
		];
		const result = groupByExercise(sets);
		expect(result[0].weight).toBe(95.5);
	});
});

describe("setsForExercise", () => {
	const set = (id, exerciseName, setNumber, _sessionId) => ({
		id,
		exerciseName,
		setNumber,
		_sessionId,
	});

	it("gathers one exercise's sets in that session, in set order", () => {
		const sets = [
			set(1, "Lateral Raises", 2, 10),
			set(2, "Lat raises", 1, 10),
			set(3, "Lateral Raises", 1, 11),
			set(4, "Squat", 1, 10),
		];
		expect(
			setsForExercise(sets, "Lateral Raises", 10).map((s) => s.id),
		).toEqual([2, 1]);
	});
});

describe("workout form helpers", () => {
	it("emptyExercise starts with one blank set", () => {
		expect(emptyExercise()).toEqual({
			exerciseName: "",
			sets: [emptySet(1)],
		});
		expect(emptySet(3)).toEqual({ setNumber: 3, reps: "", weightLbs: "" });
	});

	it("round-trips exercises through form strings and back to a payload", () => {
		const exercises = [
			{
				exerciseName: "Bench",
				sets: [{ setNumber: 1, reps: 8, weightLbs: 135 }],
			},
		];
		const form = exercisesToForm(exercises);
		expect(form[0].sets[0]).toEqual({
			setNumber: 1,
			reps: "8",
			weightLbs: "135",
		});
		expect(exercisesToPayload(form)).toEqual(exercises);
	});

	it("drops exercises with a blank name from the payload", () => {
		expect(
			exercisesToPayload([{ exerciseName: "  ", sets: [emptySet(1)] }]),
		).toEqual([]);
	});
});

describe("exerciseSummary", () => {
	it("counts exercises (by canonical name) and sets", () => {
		expect(
			exerciseSummary([
				{ exerciseName: "Bench Press", weightLbs: 135 },
				{ exerciseName: "Bench Press", weightLbs: 145 },
				{ exerciseName: "Lat raises", weightLbs: 20 },
				{ exerciseName: "Lateral Raises", weightLbs: 20 },
			]),
		).toBe("2 exercises · 4 sets");
	});

	it("handles no sets", () => {
		expect(exerciseSummary(null)).toBe("0 exercises · 0 sets");
	});

	it("uses the singular for one", () => {
		expect(exerciseSummary([{ exerciseName: "Squat" }])).toBe(
			"1 exercise · 1 set",
		);
	});
});

describe("activityRow", () => {
	const plank = (...sets) => ({ name: "Plank", kind: "time", sets });
	it("shows a weight all the holds share beside them, and a weight only some had on each hold", () => {
		const same = activityRow(
			plank(
				{ durationSeconds: 90, addedWeightLbs: 25 },
				{ durationSeconds: 60, addedWeightLbs: 25 },
			),
			"lbs",
			(n) => n,
		);
		expect(same).toEqual({ label: "+25 lbs", pills: ["1:30", "1:00"] });
		const mixed = activityRow(
			plank(
				{ durationSeconds: 90, addedWeightLbs: 25 },
				{ durationSeconds: 60 },
			),
			"lbs",
			(n) => n,
		);
		expect(mixed).toEqual({ label: null, pills: ["1:30 +25", "1:00"] });
	});
});

describe("activityRow — incline walks", () => {
	const row = (...sets) =>
		activityRow(
			{ name: "Incline Walk", kind: "distance", sets },
			"lbs",
			(n) => n,
		);
	const walk = (inclinePercent, distanceMeters = 2414) => ({
		distanceMeters,
		durationSeconds: 1800,
		inclinePercent,
	});

	it("shows the incline and speed in front of the distance and time", () => {
		expect(row(walk(12))).toEqual({
			label: "12% · 3.0 mph",
			pills: ["1.5 mi · 30:00"],
		});
		expect(row(walk(null)).label).toBe("3.0 mph");
	});

	it("puts whatever differs between laps on each lap", () => {
		expect(row(walk(12), walk(10))).toEqual({
			label: "3.0 mph",
			pills: ["1.5 mi · 30:00 · 12%", "1.5 mi · 30:00 · 10%"],
		});
		expect(row(walk(12), walk(12, 3218.7))).toEqual({
			label: "12%",
			pills: ["1.5 mi · 30:00 · 3.0 mph", "2 mi · 30:00 · 4.0 mph"],
		});
	});
});

describe("prGroups", () => {
	const group = (name, weight, reps, extra = {}) => ({
		name,
		weight,
		addedWeightLbs: 0,
		sets: reps.map((r) => ({ reps: r })),
		...extra,
	});

	it("badges the day's best group when it matches or beats the all-time PR", () => {
		const heavy = group("Bench Press", 185, [5, 5]);
		const light = group("Bench Press", 135, [10, 10, 10]);
		const prs = [
			{
				exerciseName: "Bench Press",
				maxWeightLbs: "185",
				setCount: 2,
				maxRepsInSet: 5,
			},
		];
		expect(prGroups([heavy, light], prs)).toEqual(new Set([heavy]));
	});

	it("badges a hold at its longest ever and a run at a best mile, not a slower one", () => {
		const plank = {
			name: "Plank",
			kind: "time",
			sets: [{ durationSeconds: 75 }, { durationSeconds: 50 }],
		};
		const run = {
			name: "Run",
			kind: "distance",
			sets: [{ distanceMeters: 1610, durationSeconds: 420 }],
		};
		const walk = {
			name: "Walk",
			kind: "distance",
			sets: [{ distanceMeters: 5000, durationSeconds: 3000 }],
		};
		const prs = [
			{ exerciseName: "Plank", kind: "time", durationSeconds: 75 },
			{ exerciseName: "Run", kind: "distance", mileSeconds: 420 },
		];
		expect(prGroups([plank, run, walk], prs)).toEqual(new Set([plank, run]));
		const slower = [{ ...prs[1], mileSeconds: 400 }];
		expect(prGroups([run], slower)).toEqual(new Set());
	});

	it("gives no badge when the all-time PR is better", () => {
		const today = group("Squat", 200, [5]);
		const prs = [
			{
				exerciseName: "Squat",
				maxWeightLbs: "225",
				setCount: 3,
				maxRepsInSet: 5,
			},
		];
		expect(prGroups([today], prs).size).toBe(0);
	});

	it("ranks a bodyweight lift by its most reps in one set", () => {
		const pullUps = group("Pull Ups", 150, [12, 8], { bodyweight: true });
		const prs = [
			{
				exerciseName: "Pull Ups",
				bodyweight: true,
				maxRepsInSet: 10,
				setCount: 3,
			},
		];
		expect(prGroups([pullUps], prs)).toEqual(new Set([pullUps]));
	});

	it("badges a lift with no PR yet", () => {
		const first = group("Deadlift", 225, [5]);
		expect(prGroups([first], [])).toEqual(new Set([first]));
	});
});
