// Catches a weight with an extra, missing or misplaced digit before it's
// saved, where it would set a record or pull the averages.
import { toDisplay } from "../hooks/useWeightUnit";
import { kindOfSets } from "./activity";
import { isBodyweightExercise, setRows, setsNamed } from "./workout";

/** `value` with the point moved so it's near `usual`, or null. */
function likelyFix(value, usual) {
	const moved = [value / 10, value / 100, value * 10].map(
		(n) => Math.round(n * 100) / 100,
	);
	if (usual == null) return moved[0];
	const off = (n) => Math.abs(n - usual);
	const [closest] = moved.sort((a, b) => off(a) - off(b));
	return off(closest) <= usual * 0.3 ? closest : null;
}

// Heavier than any world record; and far past your own best.
const HEAVIEST_LBS = 1100;

/**
 * The first ticked weight that looks like a typo: { index, name, value, usual,
 * fix } in the shown unit (`usual` your best, or null), else null. Weights in
 * `kept` have been confirmed.
 */
export function findLiftTypo(
	exercises,
	{ lastSetsFor, workouts, unit, kept = [] },
) {
	const shown = (lbs) => toDisplay(lbs, unit);
	for (const [index, ex] of exercises.entries()) {
		const name = ex.exerciseName.trim();
		const last = lastSetsFor(name);
		if (!name || isBodyweightExercise(ex, last)) continue;
		if ((ex.kind ?? kindOfSets(last) ?? "lift") !== "lift") continue;
		const logged = setsNamed(workouts, name).map((s) => Number(s.weightLbs));
		const best = Math.max(0, ...logged);
		const tooHeavy = best
			? (v) =>
					v > shown(Math.max(best * 4, best + 100)) ||
					v > shown(Math.max(best * 1.5, HEAVIEST_LBS))
			: (v) => v > shown(HEAVIEST_LBS);
		for (const { value, ticked, removed } of setRows(ex, last, unit)) {
			const v = Number(value.weightLbs);
			if (!ticked || removed || kept.includes(v) || !tooHeavy(v)) continue;
			const usual = best ? shown(best) : null;
			return { index, name, value: v, usual, fix: likelyFix(v, usual) };
		}
	}
	return null;
}

/** `exercise` with every typed weight of `from` changed to `to`. */
export function replaceWeight(exercise, from, to) {
	return {
		...exercise,
		sets: exercise.sets.map((s) =>
			s.weightLbs !== "" && Number(s.weightLbs) === from
				? { ...s, weightLbs: String(to) }
				: s,
		),
	};
}

/**
 * A weigh-in far from the last one ({ value, usual, fix }), else null. With
 * none before it, only a weight nobody has.
 */
export function weighInTypo(value, weights, date, unit) {
	if (!(value > 0)) return null;
	const last = (weights ?? [])
		.filter((w) => w.logDate < date)
		.sort((a, b) => b.logDate.localeCompare(a.logDate))[0];
	if (!last) {
		const odd = value < toDisplay(50, unit) || value > toDisplay(700, unit);
		return odd ? { value, usual: null, fix: null } : null;
	}
	const usual = toDisplay(Number(last.weightLbs), unit);
	return Math.abs(value - usual) > usual * 0.2
		? { value, usual, fix: likelyFix(value, usual) }
		: null;
}
