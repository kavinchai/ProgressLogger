// Goals everyone starts with, and better ones worked out from body weight.
import { addDays } from "./date";

export const DEFAULT_GOALS = {
	calorieTargetTraining: 2600,
	calorieTargetRest: 2000,
	proteinTarget: 180,
};

const NEW_ACCOUNT_DAYS = 14;

/** Still on the starting goals, with nothing logged before the last 2 weeks. */
export function needsGoals({ goals, today, workouts, nutrition }) {
	const start = addDays(today, -NEW_ACCOUNT_DAYS);
	return (
		Object.entries(DEFAULT_GOALS).every(([k, v]) => goals[k] === v) &&
		workouts.every((w) => w.sessionDate >= start) &&
		nutrition.every((n) => n.logDate >= start)
	);
}

// What each aim adds to the calories that hold weight steady, and its protein.
const AIMS = {
	lose: { kcal: -500, proteinPerLb: 1 },
	maintain: { kcal: 0, proteinPerLb: 0.8 },
	gain: { kcal: 300, proteinPerLb: 0.8 },
};
// Rough upkeep for someone who trains, and the least to suggest eating.
const KCAL_PER_LB = 15;
const REST_DAY_LESS = 300;
const MIN_KCAL = 1500;

/** Rough daily goals for a body weight and aim (lose, maintain or gain). */
export function suggestGoals(weightLbs, aim) {
	const { kcal, proteinPerLb } = AIMS[aim];
	const training = weightLbs * KCAL_PER_LB + kcal;
	const calories = (n) => Math.max(MIN_KCAL, Math.round(n / 50) * 50);
	return {
		calorieTargetTraining: calories(training),
		calorieTargetRest: calories(training - REST_DAY_LESS),
		proteinTarget: Math.round((weightLbs * proteinPerLb) / 5) * 5,
	};
}
