import { describe, expect, it } from "vitest";
import {
	digitsToSeconds,
	distanceUnit,
	exerciseKind,
	formatDigits,
	fromMeters,
	guessKind,
	isInclineWalk,
	paceLabel,
	secondsToDigits,
	splitActivityName,
	toMeters,
} from "../utils/activity";

describe("guessKind / exerciseKind", () => {
	it("guesses runs, walks and swims as distance, holds as time, the rest as lifts", () => {
		expect(guessKind("Run")).toBe("distance");
		expect(guessKind("Run 3 miles 27:44")).toBe("distance");
		expect(guessKind("Treadmill Walk")).toBe("distance");
		expect(guessKind("Swimming")).toBe("distance");
		expect(guessKind("Plank")).toBe("time");
		expect(guessKind("Dead Hang")).toBe("time");
		expect(guessKind("Barbell Row")).toBe("lift");
		expect(guessKind("Walking Lunges")).toBe("lift");
		expect(guessKind("Hanging Leg Raises")).toBe("lift");
		expect(guessKind("Bench Press")).toBe("lift");
	});

	it("knows an incline walk from a plain walk or a lift", () => {
		expect(isInclineWalk("incline walking")).toBe(true);
		expect(isInclineWalk("Incline Treadmill Walk")).toBe(true);
		expect(isInclineWalk("Walk")).toBe(false);
		expect(isInclineWalk("Incline Walking Lunges")).toBe(false);
	});

	it("a choice in the sheet wins, then last time, then the guess", () => {
		const timed = [{ durationSeconds: 60 }];
		expect(exerciseKind({ exerciseName: "Plank", kind: "lift" }, timed)).toBe(
			"lift",
		);
		expect(exerciseKind({ exerciseName: "Core Thing" }, timed)).toBe("time");
		expect(exerciseKind({ exerciseName: "Run" }, [])).toBe("distance");
	});
});

describe("units", () => {
	it("swims use yards or meters, other distances miles or km", () => {
		expect(distanceUnit("Run", "lbs")).toBe("mi");
		expect(distanceUnit("Run", "kg")).toBe("km");
		expect(distanceUnit("Swim", "lbs")).toBe("yd");
		expect(distanceUnit("Swim", "kg")).toBe("m");
	});

	it("converts to and from meters", () => {
		expect(toMeters("3", "mi")).toBe(4828);
		expect(fromMeters(4828, "mi")).toBe(3);
		expect(fromMeters(1371.6, "yd")).toBe(1500);
		expect(paceLabel(4828, 1664, "mi")).toBe("9:15/mi");
		expect(paceLabel(5000, 1500, "km")).toBe("5:00/km");
		expect(paceLabel(4828, null, "mi")).toBeNull();
	});
});

describe("times typed as digits", () => {
	it("fills in from the right like a timer", () => {
		expect(formatDigits("5")).toBe("0:05");
		expect(formatDigits("130")).toBe("1:30");
		expect(formatDigits("2744")).toBe("27:44");
		expect(formatDigits("10230")).toBe("1:02:30");
		expect(formatDigits("")).toBe("");
		expect(digitsToSeconds("2744")).toBe(1664);
		expect(digitsToSeconds("10230")).toBe(3750);
		expect(secondsToDigits(90)).toBe("130");
		expect(secondsToDigits(3750)).toBe("10230");
	});
});

describe("splitActivityName", () => {
	it("takes the numbers out of a typed run or hold", () => {
		expect(splitActivityName("Run 3 miles 27:44")).toEqual({
			name: "Run",
			distanceMeters: 4828,
			durationSeconds: 1664,
		});
		expect(splitActivityName("ran 5k")).toEqual({
			name: "Run",
			distanceMeters: 5000,
			durationSeconds: null,
		});
		expect(splitActivityName("Plank 60s")).toEqual({
			name: "Plank",
			distanceMeters: null,
			durationSeconds: 60,
		});
	});

	it("leaves lifts and plain names alone", () => {
		expect(splitActivityName("Bicep Curls 21s")).toBeNull();
		expect(splitActivityName("Run")).toBeNull();
		expect(splitActivityName("Bench Press")).toBeNull();
		expect(splitActivityName("Walking Lunges 20m")).toBeNull();
		expect(splitActivityName("Sled Push 20m")).toBeNull();
		expect(splitActivityName("Bench Press 3k")).toBeNull();
	});

	it("reads a bare m on a hold as minutes", () => {
		expect(splitActivityName("Side Plank 2m")).toEqual({
			name: "Side Plank",
			distanceMeters: null,
			durationSeconds: 120,
		});
	});
});
