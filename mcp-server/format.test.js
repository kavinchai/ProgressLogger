import { test } from "node:test";
import assert from "node:assert/strict";
import { exerciseLines, text, todayIn } from "./format.js";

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
