import { toDisplay, fromDisplay } from "../hooks/useWeightUnit";
import { addDays } from "./date";

const EXERCISE_NAME_ALIASES = {
	"lat raises": "Lateral Raises",
	"lat raise": "Lateral Raises",
};

/** Map common misnamed exercises to their canonical form. Returns input unchanged otherwise. */
export function canonicalExerciseName(name) {
	if (!name) return name;
	return EXERCISE_NAME_ALIASES[name.toLowerCase().trim()] ?? name;
}

export function groupByExercise(exerciseSets) {
	const map = {};
	for (const s of exerciseSets ?? []) {
		const name = canonicalExerciseName(s.exerciseName);
		// Bodyweight sets group by their extra: the total follows body weight.
		const added = s.addedWeightLbs == null ? 0 : parseFloat(s.addedWeightLbs);
		const key = s.bodyweight
			? `${name}__bw__${added}`
			: `${name}__${s.weightLbs}`;
		if (!map[key])
			map[key] = s.bodyweight
				? {
						name,
						weight: NaN,
						bodyweight: true,
						addedWeightLbs: added,
						sets: [],
					}
				: { name, weight: parseFloat(s.weightLbs), sets: [] };
		map[key].sets.push(s);
	}
	return Object.values(map)
		.sort(
			(a, b) =>
				a.name.localeCompare(b.name) ||
				(b.weight || 0) - (a.weight || 0) ||
				(b.addedWeightLbs ?? 0) - (a.addedWeightLbs ?? 0),
		)
		.map((g) => ({
			...g,
			sets: g.sets.sort((a, b) => a.setNumber - b.setNumber),
		}));
}

/**
 * Every set of one exercise in one session, in set order. Its rows split by
 * weight, but the edit sheet saves (and so replaces) all of them at once.
 */
export function setsForExercise(exerciseSets, name, sessionId) {
	return (exerciseSets ?? [])
		.filter(
			(s) =>
				canonicalExerciseName(s.exerciseName) === name &&
				(s._sessionId ?? sessionId) === sessionId,
		)
		.sort((a, b) => a.setNumber - b.setNumber);
}

/** "185 lbs", or "BW" / "BW + 25 lbs" for a bodyweight group. */
// PR order, highest first: weight (most reps in a set for a bodyweight lift),
// then the number of sets, then the most reps in one set.
function prTuple(group) {
	const maxRepsInSet = group.sets.reduce((m, s) => Math.max(m, s.reps ?? 0), 0);
	return {
		weight: group.bodyweight ? maxRepsInSet : group.weight,
		setCount: group.sets.length,
		maxRepsInSet,
	};
}

function comparePR(a, b) {
	if (a.weight !== b.weight) return a.weight - b.weight;
	if (a.setCount !== b.setCount) return a.setCount - b.setCount;
	return a.maxRepsInSet - b.maxRepsInSet;
}

/**
 * The exercise groups that earn a PR badge: the day's best group for its lift,
 * when it matches or beats the all-time PR from GET /progress/prs.
 */
export function prGroups(groups, prs) {
	const allTime = Object.fromEntries(
		(prs ?? []).map((pr) => [
			pr.exerciseName,
			{
				weight: pr.bodyweight
					? (pr.maxRepsInSet ?? 0)
					: parseFloat(pr.maxWeightLbs),
				setCount: pr.setCount ?? 0,
				maxRepsInSet: pr.maxRepsInSet ?? 0,
			},
		]),
	);
	const best = {};
	for (const g of groups) {
		const t = prTuple(g);
		if (!best[g.name] || comparePR(t, best[g.name]) > 0) best[g.name] = t;
	}
	return new Set(
		groups.filter(
			(g) =>
				comparePR(prTuple(g), best[g.name]) === 0 &&
				(!allTime[g.name] || comparePR(best[g.name], allTime[g.name]) >= 0),
		),
	);
}

export function weightLabel(group, unit, toDisplay) {
	if (!group.bodyweight) return `${toDisplay(group.weight)} ${unit}`;
	return group.addedWeightLbs > 0
		? `BW + ${toDisplay(group.addedWeightLbs)} ${unit}`
		: "BW";
}

/** "3 exercises · 9 sets" for a session's sets. */
export function exerciseSummary(exerciseSets) {
	const sets = exerciseSets ?? [];
	const exercises = new Set(
		sets.map((s) => canonicalExerciseName(s.exerciseName)),
	).size;
	const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
	return `${plural(exercises, "exercise")} · ${plural(sets.length, "set")}`;
}

// ── Workout form state ⇄ API payload ─────────────────────────────────────────

export function emptySet(num) {
	return { setNumber: num, reps: "", weightLbs: "" };
}

export function emptyExercise() {
	return { exerciseName: "", sets: [emptySet(1)] };
}

export function exercisesToForm(exercises, unit = "lbs") {
	return (exercises ?? []).map((ex) => {
		const bodyweight = (ex.sets ?? []).some((s) => s.bodyweight);
		return {
			exerciseName: ex.exerciseName,
			...(bodyweight && { bodyweight: true }),
			sets: (ex.sets ?? []).map((s) => ({
				setNumber: s.setNumber,
				reps: String(s.reps),
				weightLbs: String(toDisplay(s.weightLbs, unit) ?? ""),
				...(s.bodyweight && {
					added:
						s.addedWeightLbs == null
							? ""
							: String(toDisplay(Number(s.addedWeightLbs), unit)),
				}),
			})),
		};
	});
}

// ── Option A set entry: last time filled in, tick to log ─────────────────────

const typed = (v) => v != null && v !== "";

/** Most of last time's sets were bodyweight. */
function lastWasBodyweight(lastSets) {
	const bw = lastSets.filter((s) => s.bodyweight).length;
	return bw * 2 > lastSets.length;
}

/** Bodyweight unless chosen otherwise; until chosen, follows last time. */
export function isBodyweightExercise(exercise, lastSets = []) {
	return exercise.bodyweight ?? lastWasBodyweight(lastSets);
}

/** The sets of `name` from the latest earlier session (not `excludeSessionId`). */
export function lastTimeSets(workouts, name, date, excludeSessionId) {
	const key = canonicalExerciseName(name ?? "")
		.trim()
		.toLowerCase();
	if (!key || !Array.isArray(workouts)) return [];
	let best = null;
	for (const w of workouts) {
		if (w.id === excludeSessionId || (date && w.sessionDate > date)) continue;
		const sets = (w.exerciseSets ?? []).filter(
			(s) => canonicalExerciseName(s.exerciseName).trim().toLowerCase() === key,
		);
		if (!sets.length) continue;
		if (
			!best ||
			w.sessionDate > best.date ||
			(w.sessionDate === best.date && w.id > best.id)
		)
			best = { date: w.sessionDate, id: w.id, sets };
	}
	return best ? [...best.sets].sort((a, b) => a.setNumber - b.setNumber) : [];
}

/** The weigh-in on `date`, or the latest one before it: { weightLbs, logDate }. */
export function bodyWeightOn(weights, date) {
	let best = null;
	for (const w of weights ?? []) {
		if (w.logDate > date) continue;
		if (!best || w.logDate > best.logDate) best = w;
	}
	return best
		? { weightLbs: Number(best.weightLbs), logDate: best.logDate }
		: null;
}

/**
 * Average of the weigh-ins from `today` and the 6 days before. Only those days
 * count: with none in them there is no average (null), never an older weight.
 */
export function sevenDayAverage(weights, today) {
	const from = addDays(today, -6);
	const inRange = (weights ?? []).filter(
		(w) => w.logDate >= from && w.logDate <= today,
	);
	if (!inRange.length) return null;
	const total = inRange.reduce((sum, w) => sum + Number(w.weightLbs), 0);
	return {
		averageLbs: Math.round((total / inRange.length) * 10) / 10,
		count: inRange.length,
		from,
		to: today,
	};
}

/** A saved set as form strings in the shown unit. */
function lastAsGhost(set, unit) {
	return {
		weightLbs: String(toDisplay(Number(set.weightLbs), unit)),
		reps: String(set.reps),
		added:
			set.bodyweight && set.addedWeightLbs != null
				? String(toDisplay(Number(set.addedWeightLbs), unit))
				: "",
	};
}

/**
 * The rows shown for one exercise: as many as were typed or done last time.
 * Each row has the set (a blank one past what was typed), its grey `ghost`
 * (last time's numbers, or the row above's for a row past last time), the
 * `value` it saves as (typed numbers, else the ghost) and whether it's ticked.
 */
export function setRows(exercise, lastSets = [], unit = "lbs") {
	const count = Math.max(exercise.sets.length, lastSets.length);
	const rows = [];
	for (let i = 0; i < count; i++) {
		const set = exercise.sets[i] ?? {
			setNumber: i + 1,
			reps: "",
			weightLbs: "",
		};
		const ghost = lastSets[i]
			? lastAsGhost(lastSets[i], unit)
			: (rows[i - 1]?.value ?? null);
		const pick = (field) =>
			typed(set[field]) ? set[field] : (ghost?.[field] ?? "");
		rows.push({
			set,
			ghost,
			value: {
				weightLbs: pick("weightLbs"),
				reps: pick("reps"),
				added: pick("added"),
			},
			ticked:
				set.done ??
				(typed(set.reps) || typed(set.weightLbs) || typed(set.added)),
			removed: Boolean(set.removed),
		});
	}
	return rows;
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Form state → API sets. Only ticked sets are saved (deleted ones never), using last time's numbers
 * where nothing was typed. A bodyweight set saves body weight plus its extra.
 * `lastSetsFor(name)` gives last time's sets; `bodyWeightLbs` the weigh-in.
 */
export function exercisesToPayload(
	exercises,
	unit = "lbs",
	{ lastSetsFor = () => [], bodyWeightLbs = null } = {},
) {
	return exercises
		.filter((ex) => ex.exerciseName.trim())
		.map((ex) => {
			const name = ex.exerciseName.trim();
			const last = lastSetsFor(name) ?? [];
			const bodyweight = isBodyweightExercise(ex, last);
			const sets = setRows(ex, last, unit)
				.filter((row) => row.ticked && !row.removed)
				.map((row, i) => {
					const reps = parseInt(row.value.reps) || 0;
					if (!bodyweight) {
						return {
							setNumber: i + 1,
							reps,
							weightLbs: fromDisplay(row.value.weightLbs, unit) || 0,
						};
					}
					const added = fromDisplay(row.value.added, unit) || 0;
					return {
						setNumber: i + 1,
						reps,
						weightLbs: round1((bodyWeightLbs ?? 0) + added),
						bodyweight: true,
						addedWeightLbs: added > 0 ? added : null,
					};
				});
			return { exerciseName: name, sets };
		})
		.filter((ex) => ex.sets.length > 0);
}
