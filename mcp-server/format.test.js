import { test } from "node:test";
import assert from "node:assert/strict";
import {
	exerciseLines,
	exercisesMissingNumbers,
	prLine,
	text,
	todayIn,
	toMeters,
	toSetPayload,
} from "./format.js";

test("text wraps a string as one MCP text result", () => {
	assert.deepEqual(text("hi"), { content: [{ type: "text", text: "hi" }] });
});

test("exerciseLines lists each exercise once with its sets, in order", () => {
	const sets = [
		{ exerciseName: "Squat", reps: 5, weightLbs: 225 },
		{ exerciseName: "Bench", reps: 8, weightLbs: 135 },
		{ exerciseName: "Squat", reps: 3, weightLbs: 245 },
	];
	assert.deepEqual(exerciseLines(sets, "  "), [
		"  • Squat: 5 reps @ 225 lbs, 3 reps @ 245 lbs",
		"  • Bench: 8 reps @ 135 lbs",
	]);
	assert.deepEqual(exerciseLines(undefined), []);
});

test("describes runs by distance and time, and holds by time and added weight", () => {
	const sets = [
		{ exerciseName: "Run", distanceMeters: 4828, durationSeconds: 1664 },
		{ exerciseName: "Walk", distanceMeters: 3218.7, durationSeconds: null },
		{ exerciseName: "Plank", durationSeconds: 60, addedWeightLbs: 25 },
		{ exerciseName: "Dead Hang", durationSeconds: 3725 },
	];
	assert.deepEqual(exerciseLines(sets), [
		"• Run: 3 mi in 27:44",
		"• Walk: 2 mi",
		"• Plank: 1:00 hold +25 lbs",
		"• Dead Hang: 1:02:05 hold",
	]);
});

test("toMeters converts each distance unit", () => {
	assert.equal(toMeters(3, "mi"), 4828);
	assert.equal(toMeters(5, "km"), 5000);
	assert.equal(toMeters(100, "yd"), 91.4);
	assert.equal(toMeters(1500, "m"), 1500);
});

test("todayIn gives the date in the user's time zone", () => {
	// 03:00 UTC on Dec 10 is still Dec 9 in New York.
	const now = new Date("2026-12-10T03:00:00Z");
	assert.equal(todayIn("America/New_York", now), "2026-12-09");
	assert.equal(todayIn("Asia/Tokyo", now), "2026-12-10");
});

test("todayIn falls back to the server's date for a missing or bad zone", () => {
	const now = new Date(2026, 11, 10, 12);
	assert.equal(todayIn(undefined, now), "2026-12-10");
	assert.equal(todayIn("Not/AZone", now), "2026-12-10");
});

test("toSetPayload sends a run in meters and fills a lift's missing reps and weight with 0", () => {
	assert.deepEqual(
		toSetPayload({
			setNumber: 1,
			distance: 5,
			distanceUnit: "km",
			durationSeconds: 1570,
		}),
		{
			setNumber: 1,
			reps: 0,
			weightLbs: 0,
			distanceMeters: 5000,
			durationSeconds: 1570,
		},
	);
	assert.deepEqual(toSetPayload({ setNumber: 2, distance: 3 }), {
		setNumber: 2,
		reps: 0,
		weightLbs: 0,
		distanceMeters: 4828,
	});
	assert.deepEqual(
		toSetPayload({ setNumber: 1, durationSeconds: 60, addedWeightLbs: 25 }),
		{
			setNumber: 1,
			reps: 0,
			weightLbs: 0,
			durationSeconds: 60,
			addedWeightLbs: 25,
		},
	);
});

test("exercisesMissingNumbers names exercises with a set that has no reps, distance or time", () => {
	assert.deepEqual(
		exercisesMissingNumbers([
			{
				exerciseName: "Bench",
				sets: [{ setNumber: 1, reps: 5, weightLbs: 135 }],
			},
			{ exerciseName: "Run", sets: [{ setNumber: 1, distance: 3 }] },
			{ exerciseName: "Squat", sets: [{ setNumber: 1, weightLbs: 225 }] },
		]),
		["Squat"],
	);
});

test("prLine shows a lift, a longest hold with its weight, and a run's best times", () => {
	assert.equal(
		prLine({
			exerciseName: "Bench",
			maxWeightLbs: "185.00",
			setCount: 1,
			maxRepsInSet: 5,
			achievedDate: "2026-12-01",
		}),
		"• Bench: 185 lbs × 1 set (top set 5 reps, 2026-12-01)",
	);
	assert.equal(
		prLine({
			exerciseName: "Plank",
			kind: "time",
			durationSeconds: 90,
			addedWeightLbs: 25,
			achievedDate: "2026-12-02",
		}),
		"• Plank: longest hold 1:30 +25 lbs (2026-12-02)",
	);
	assert.equal(
		prLine({
			exerciseName: "Run",
			kind: "distance",
			mileSeconds: 400,
			fiveKSeconds: 1500,
		}),
		"• Run: best Mile 6:40, 5K 25:00",
	);
});

test("swims are described in meters", () => {
	assert.deepEqual(
		exerciseLines([{ exerciseName: "Swim", distanceMeters: 1500 }]),
		["• Swim: 1500 m"],
	);
});

test("an incline walk is sent with its incline, and described with it", () => {
	assert.deepEqual(
		toSetPayload({
			setNumber: 1,
			distance: 1.5,
			durationSeconds: 1800,
			inclinePercent: 12,
		}),
		{
			setNumber: 1,
			reps: 0,
			weightLbs: 0,
			distanceMeters: 2414,
			durationSeconds: 1800,
			inclinePercent: 12,
		},
	);
	assert.deepEqual(
		exerciseLines([
			{
				exerciseName: "Incline Walk",
				distanceMeters: 2414,
				durationSeconds: 1800,
				inclinePercent: 12,
			},
		]),
		["• Incline Walk: 1.5 mi in 30:00 at 12% incline"],
	);
});
