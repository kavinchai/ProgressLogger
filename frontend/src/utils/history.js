import { localDateStr, avg, addDays } from "./date";

// Pure helpers for the History pages (Weekly / Total).

const toNumber = (s) => (s == null ? null : Number(s));

// Every 'YYYY-MM-DD' from start to end inclusive, ascending.
export function datesBetween(start, end) {
	const dates = [];
	for (
		let d = new Date(`${start}T00:00:00`);
		d <= new Date(`${end}T00:00:00`);
		d.setDate(d.getDate() + 1)
	) {
		dates.push(localDateStr(d));
	}
	return dates;
}

// Averages of the logged values in a set of day rows (from buildDayRows).
export function summarize(rows) {
	return {
		weight: toNumber(avg(rows.map((r) => r.weight))),
		calories: toNumber(avg(rows.map((r) => r.calories))),
		protein: toNumber(avg(rows.map((r) => r.protein))),
		steps: toNumber(avg(rows.map((r) => r.steps))),
		workouts: rows.filter((r) => r.workout).length,
	};
}

// monthWeeks padded with the weeks after it to always six, so every month's
// calendar is the same height.
export function calendarWeeks(ym) {
	const weeks = monthWeeks(ym);
	while (weeks.length < 6) {
		const last = weeks.at(-1)[6];
		weeks.push(Array.from({ length: 7 }, (_, i) => addDays(last, i + 1)));
	}
	return weeks;
}

// The Sunday-start weeks ('YYYY-MM-DD' × 7) covering month 'YYYY-MM'.
export function monthWeeks(ym) {
	const [y, m] = ym.split("-").map(Number);
	const first = new Date(y, m - 1, 1);
	const last = localDateStr(new Date(y, m, 0));
	const weeks = [];
	const d = new Date(y, m - 1, 1 - first.getDay());
	while (localDateStr(d) <= last) {
		const week = [];
		for (let i = 0; i < 7; i++) {
			week.push(localDateStr(d));
			d.setDate(d.getDate() + 1);
		}
		weeks.push(week);
	}
	return weeks;
}

// Ring and bar measures, outermost ring first.
export const GOAL_METRICS = ["calories", "protein", "steps"];

// How far round a goal ring is: 0–1, or null with nothing logged or no goal.
export function ringProgress(value, goal) {
	if (value == null || !goal) return null;
	return Math.min(1, Math.max(0, value / goal));
}

// A day's goal for a ring: rest days use the rest-day calorie goal.
export function dayGoal(key, row, goals) {
	if (key === "calories") {
		return row.nutritionEntry?.dayType === "rest"
			? goals.calorieTargetRest
			: goals.calorieTargetTraining;
	}
	if (key === "protein") return goals.proteinTarget;
	return goals.stepsTarget ?? 10000;
}
