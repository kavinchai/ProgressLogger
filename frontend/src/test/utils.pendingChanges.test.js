import { describe, expect, it } from "vitest";
import { applyChange, dataFor } from "../utils/pendingChanges";

const change = (method, url, body, extra) => ({
	id: "c1",
	tempId: -1,
	method,
	url,
	body,
	...extra,
});
const set = (setNumber, reps, weightLbs) => ({ setNumber, reps, weightLbs });

describe("dataFor", () => {
	it.each([
		["post", "/friends/invites"],
		["post", "/auth/login"],
		["get", "/weight"],
	])("%s %s needs a connection", (method, url) => {
		expect(dataFor(method, url)).toBeNull();
	});
});

describe("applyChange — weight and steps", () => {
	it("adds a day in date order, and replaces one already logged", () => {
		const before = [
			{ id: 1, logDate: "2026-04-01", weightLbs: 180 },
			{ id: 2, logDate: "2026-04-03", weightLbs: 181 },
		];
		const added = applyChange(
			before,
			change("post", "/weight", { logDate: "2026-04-02", weightLbs: 182 }),
		);
		expect(added.map((w) => [w.id, w.weightLbs])).toEqual([
			[1, 180],
			[-1, 182],
			[2, 181],
		]);
		const edited = applyChange(
			before,
			change("post", "/weight", { logDate: "2026-04-03", weightLbs: 179 }),
		);
		expect(edited[1]).toEqual({ id: 2, logDate: "2026-04-03", weightLbs: 179 });
		expect(edited).toHaveLength(2);
	});

	it("deletes a day", () => {
		const before = [{ id: 1, logDate: "2026-04-01", steps: 900 }];
		expect(applyChange(before, change("delete", "/steps/1"))).toEqual([]);
	});
});

describe("applyChange — nutrition", () => {
	const meal = (id, mealLabel, calories) => ({
		id,
		mealLabel,
		mealName: null,
		restaurant: null,
		calories,
		proteinGrams: 10,
	});
	const day = (...meals) => ({
		id: 5,
		logDate: "2026-04-01",
		dayType: "training",
		totalCalories: meals.reduce((sum, m) => sum + m.calories, 0),
		totalProtein: meals.length * 10,
		meals,
	});

	it("starts a day, and changes its type without losing its meals", () => {
		const body = { logDate: "2026-04-01", dayType: "rest" };
		expect(applyChange([], change("post", "/nutrition", body))).toEqual([
			{ id: -1, ...body, totalCalories: 0, totalProtein: 0, meals: [] },
		]);
		const [edited] = applyChange(
			[day(meal(1, "Lunch", 500))],
			change("post", "/nutrition", body),
		);
		expect(edited).toMatchObject({ id: 5, dayType: "rest" });
		expect(edited.meals).toHaveLength(1);
	});

	it("adds, edits and deletes a meal, keeping the order and totals right", () => {
		const before = [day(meal(1, "Lunch", 500), meal(2, "Snack", 100))];
		const [added] = applyChange(
			before,
			change("post", "/nutrition/5/meals", {
				mealLabel: "Breakfast",
				calories: 300,
				proteinGrams: 20,
			}),
		);
		expect(added.meals.map((m) => m.mealLabel)).toEqual([
			"Breakfast",
			"Lunch",
			"Snack",
		]);
		expect(added).toMatchObject({ totalCalories: 900, totalProtein: 40 });

		const [edited] = applyChange(
			before,
			change("put", "/nutrition/5/meals/1", {
				mealLabel: "Lunch",
				calories: 650,
				proteinGrams: 30,
			}),
		);
		expect(edited).toMatchObject({ totalCalories: 750, totalProtein: 40 });

		const [deleted] = applyChange(
			before,
			change("delete", "/nutrition/5/meals/1"),
		);
		expect(deleted.meals.map((m) => m.id)).toEqual([2]);
		expect(deleted.totalCalories).toBe(100);
	});
});

describe("applyChange — workouts", () => {
	const squats = {
		id: 3,
		sessionDate: "2026-04-01",
		sessionName: "Legs",
		exerciseSets: [{ id: 1, exerciseName: "Squats", ...set(1, 5, 225) }],
	};

	it("adds a workout, using the name a lift is already saved under", () => {
		const after = applyChange(
			[squats],
			change("post", "/workouts", {
				sessionDate: "2026-04-03",
				sessionName: null,
				exercises: [{ exerciseName: "squat", sets: [set(1, 5, 230)] }],
			}),
		);
		expect(after).toHaveLength(2);
		expect(after[1]).toMatchObject({
			id: -1,
			sessionDate: "2026-04-03",
			exerciseSets: [{ exerciseName: "Squats", reps: 5, weightLbs: 230 }],
		});
	});

	it("replaces an exercise's sets, renames, and deletes an exercise", () => {
		const url = "/workouts/3/exercises";
		const [edited] = applyChange(
			[squats],
			change("post", url, {
				exerciseName: "Squats",
				sets: [set(1, 5, 225), set(2, 5, 235)],
			}),
		);
		expect(edited.exerciseSets.map((s) => s.weightLbs)).toEqual([225, 235]);

		const [renamed] = applyChange(
			[squats],
			change("patch", "/workouts/3/name", { sessionName: "Leg Day" }),
		);
		expect(renamed.sessionName).toBe("Leg Day");

		const [emptied] = applyChange(
			[squats],
			change("delete", url, undefined, { params: { name: "squats" } }),
		);
		expect(emptied.exerciseSets).toEqual([]);
	});

	it("renames an exercise, and fixes its capitals when no other day has it", () => {
		const url = "/workouts/3/exercises";
		const rename = (exerciseName, list = [squats]) =>
			applyChange(
				list,
				change("post", url, {
					exerciseName,
					renamedFrom: "Squats",
					sets: [set(1, 5, 225)],
				}),
			)[0].exerciseSets.map((s) => s.exerciseName);
		expect(rename("Front Squats")).toEqual(["Front Squats"]);
		expect(rename("SQUATS")).toEqual(["SQUATS"]);
		expect(rename("SQUATS", [squats, { ...squats, id: 4 }])).toEqual([
			"Squats",
		]);
	});
});
