import { toDisplay, fromDisplay } from "../hooks/useWeightUnit";
import { addDays } from "./date";
import {
	clock,
	digitsToSeconds,
	distanceUnit,
	exerciseKind,
	fromMeters,
	isInclineWalk,
	isRun,
	kindOfSets,
	paceLabel,
	secondsToDigits,
	speedOf,
	speedUnit,
	timeOver,
	toMeters,
	walkToForm,
	workOutWalk,
} from "./activity";

const isActivitySet = (s) =>
	s.distanceMeters != null || s.durationSeconds != null;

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
		// A run or hold is one group per name: it has no weight to split by.
		if (isActivitySet(s)) {
			const key = `${name}__activity`;
			if (!map[key])
				map[key] = {
					name,
					weight: NaN,
					kind: s.distanceMeters != null ? "distance" : "time",
					sets: [],
				};
			map[key].sets.push(s);
			continue;
		}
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
	const activityBadges = activityPRGroups(groups, prs);
	groups = groups.filter((g) => !g.kind);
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
	return new Set([
		...activityBadges,
		...groups.filter(
			(g) =>
				comparePR(prTuple(g), best[g.name]) === 0 &&
				(!allTime[g.name] || comparePR(best[g.name], allTime[g.name]) >= 0),
		),
	]);
}

const RUN_BESTS = [
	["mileSeconds", 1609.344],
	["fiveKSeconds", 5000],
	["tenKSeconds", 10000],
];

/** A hold matching its longest ever, or a run matching a best mile, 5K or 10K. */
function activityPRGroups(groups, prs) {
	const byName = Object.fromEntries(
		(prs ?? []).map((p) => [p.exerciseName, p]),
	);
	return groups.filter((g) => {
		const pr = byName[g.name];
		if (!pr || pr.kind !== g.kind) return false;
		if (g.kind === "time") {
			const longest = Math.max(...g.sets.map((s) => s.durationSeconds ?? 0));
			return longest > 0 && longest >= pr.durationSeconds;
		}
		if (!isRun(g.name)) return false;
		return RUN_BESTS.some(([field, meters]) =>
			g.sets.some((s) => {
				const t = timeOver(s.distanceMeters, s.durationSeconds, meters);
				return t != null && pr[field] != null && t <= pr[field];
			}),
		);
	});
}

/**
 * A run or hold's row: a label in front ("+25 lbs" for a weighted hold, the
 * pace for one timed run) and a pill per set ("1:00", "3 mi · 27:44"). An
 * incline walk's label is its incline and speed.
 */
export function activityRow(group, unit, toDisplay) {
	const dUnit = distanceUnit(group.name, unit);
	if (group.kind === "time") {
		// One added weight for every hold goes beside them; if it differs, each
		// hold shows its own.
		const added = group.sets.map((s) => Number(s.addedWeightLbs) || 0);
		const same = added.every((a) => a === added[0]);
		return {
			label: same && added[0] > 0 ? `+${toDisplay(added[0])} ${unit}` : null,
			pills: group.sets.map(
				(s, i) =>
					clock(s.durationSeconds) +
					(!same && added[i] > 0 ? ` +${toDisplay(added[i])}` : ""),
			),
		};
	}
	if (isInclineWalk(group.name)) return inclineWalkRow(group.sets, dUnit);
	const [only] = group.sets;
	return {
		label:
			group.sets.length === 1
				? paceLabel(only.distanceMeters, only.durationSeconds, dUnit)
				: null,
		pills: group.sets.map((s) => distancePill(s, dUnit)),
	};
}

/** "3 mi · 27:44", or just the distance without a time. */
const distancePill = (s, dUnit, ...more) =>
	[
		`${fromMeters(s.distanceMeters, dUnit)} ${dUnit}`,
		s.durationSeconds != null && clock(s.durationSeconds),
		...more,
	]
		.filter(Boolean)
		.join(" · ");

/** "12% · 3.0 mph" in front; an incline or speed that differs goes on each lap. */
function inclineWalkRow(sets, dUnit) {
	const inclines = sets.map((s) =>
		s.inclinePercent == null ? null : `${Number(s.inclinePercent)}%`,
	);
	const speeds = sets.map((s) => {
		const speed = speedOf(s.distanceMeters, s.durationSeconds, dUnit);
		return speed && `${speed} ${speedUnit(dUnit)}`;
	});
	const shared = (values) => values.every((v) => v === values[0]);
	const [incline, speed] = [shared(inclines), shared(speeds)];
	return {
		label:
			[incline && inclines[0], speed && speeds[0]]
				.filter(Boolean)
				.join(" · ") || null,
		pills: sets.map((s, i) =>
			distancePill(s, dUnit, !incline && inclines[i], !speed && speeds[i]),
		),
	};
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
		const logged = kindOfSets(ex.sets);
		// An incline walk saved with only a time still gets its columns.
		const kind =
			logged === "time" && isInclineWalk(ex.exerciseName) ? "distance" : logged;
		if (kind === "distance" || kind === "time") {
			const dUnit = distanceUnit(ex.exerciseName, unit);
			const added = (s) => Number(s.addedWeightLbs) || 0;
			const walk = kind === "distance" && isInclineWalk(ex.exerciseName);
			return {
				exerciseName: ex.exerciseName,
				kind,
				...(unit === "kg" && { loggedLbs: weightsIn(ex.sets) }),
				...(kind === "time" && {
					addedWeight: ex.sets.some((s) => added(s) > 0),
				}),
				// `logged`: saved as is, so a blank (no time, no weight) stays blank
				// instead of taking the set above's.
				sets: ex.sets.map((s) => ({
					setNumber: s.setNumber,
					logged: true,
					...(walk
						? walkToForm(s, dUnit)
						: kind === "distance"
							? {
									distance:
										s.distanceMeters == null
											? ""
											: String(fromMeters(s.distanceMeters, dUnit)),
									time: secondsToDigits(s.durationSeconds),
								}
							: {
									time: secondsToDigits(s.durationSeconds),
									added: added(s) > 0 ? String(toDisplay(added(s), unit)) : "",
								}),
				})),
			};
		}
		const bodyweight = (ex.sets ?? []).some((s) => s.bodyweight);
		return {
			exerciseName: ex.exerciseName,
			...(bodyweight && { bodyweight: true }),
			...(unit === "kg" && { loggedLbs: weightsIn(ex.sets) }),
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

/** Something was typed in a set's field. */
export const typed = (v) => v != null && v !== "";

/** Most of last time's sets were bodyweight. */
function lastWasBodyweight(lastSets) {
	const bw = lastSets.filter((s) => s.bodyweight).length;
	return bw * 2 > lastSets.length;
}

/** A hold's Added Weight switch: as chosen, else on when last time had weight. */
export function hasAddedWeight(exercise, lastSets = []) {
	return (
		exercise.addedWeight ??
		lastSets.some((s) => (Number(s.addedWeightLbs) || 0) > 0)
	);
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

/**
 * The latest earlier workout called `name` (any capitals) with something in
 * it: its exercise names in order, or [].
 */
export function lastWorkoutExercises(workouts, name, date, excludeSessionId) {
	const key = (n) => (n ?? "").trim().toLowerCase();
	if (!key(name) || !Array.isArray(workouts)) return [];
	const [last] = workouts
		.filter(
			(w) =>
				w.id !== excludeSessionId &&
				w.sessionDate <= date &&
				key(w.sessionName) === key(name) &&
				w.exerciseSets?.length > 0,
		)
		.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate) || b.id - a.id);
	return exerciseNames(last?.exerciseSets);
}

/** Each exercise in `sets` once, in order. */
export function exerciseNames(sets) {
	return [
		...new Set((sets ?? []).map((s) => canonicalExerciseName(s.exerciseName))),
	];
}

/** Every exercise you've logged, the latest day's first. */
export function recentExercises(workouts) {
	return exerciseNames(
		(Array.isArray(workouts) ? [...workouts] : [])
			.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
			.flatMap((w) => w.exerciseSets ?? []),
	);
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
function lastAsGhost(set, unit, dUnit, walk) {
	if (walk) return walkToForm(set, dUnit);
	if (isActivitySet(set)) {
		const added = Number(set.addedWeightLbs) || 0;
		return {
			time: secondsToDigits(set.durationSeconds),
			distance:
				set.distanceMeters == null
					? ""
					: String(fromMeters(set.distanceMeters, dUnit)),
			added: added > 0 ? String(toDisplay(added, unit)) : "",
		};
	}
	return {
		weightLbs: String(toDisplay(Number(set.weightLbs), unit)),
		reps: String(set.reps),
		added:
			set.bodyweight && set.addedWeightLbs != null
				? String(toDisplay(Number(set.addedWeightLbs), unit))
				: "",
	};
}

/** The boxes each kind of exercise has. */
const KIND_FIELDS = {
	lift: ["weightLbs", "reps", "added"],
	time: ["time", "added"],
	distance: ["distance", "time"],
};
/** An incline walk's: only one of speed and distance is ever filled in. */
const WALK_FIELDS = ["time", "incline", "speed", "distance"];

/**
 * The rows shown for one exercise: as many as were typed or done last time.
 * Each row has the set (a blank one past what was typed), its grey `ghost`
 * (last time's numbers, or the row above's for a row past last time), the
 * `value` it saves as (typed numbers, else the ghost) and whether it's ticked.
 */
export function setRows(exercise, lastSets = [], unit = "lbs") {
	const dUnit = distanceUnit(exercise.exerciseName, unit);
	const kind = exerciseKind(exercise, lastSets);
	const walk = kind === "distance" && isInclineWalk(exercise.exerciseName);
	const fields = walk ? WALK_FIELDS : KIND_FIELDS[kind];
	const count = Math.max(exercise.sets.length, lastSets.length);
	const rows = [];
	for (let i = 0; i < count; i++) {
		let set = exercise.sets[i] ?? {
			setNumber: i + 1,
			reps: "",
			weightLbs: "",
		};
		// An incline walk renamed to a plain one keeps the distance it worked out.
		if (kind === "distance" && !walk && typed(set.speed))
			set = { ...set, distance: workOutWalk(set, dUnit).distance };
		const ghost = set.logged
			? null
			: lastSets[i]
				? lastAsGhost(lastSets[i], unit, dUnit, walk)
				: (rows[i - 1]?.value ?? null);
		const pick = (field) => {
			if (typed(set[field])) return set[field];
			// A typed speed or distance replaces whichever last time had.
			const other = { speed: "distance", distance: "speed" }[field];
			if (walk && other && typed(set[other])) return "";
			return ghost?.[field] ?? "";
		};
		rows.push({
			set,
			ghost,
			value: Object.fromEntries(fields.map((f) => [f, pick(f)])),
			ticked:
				set.done ??
				[
					"reps",
					"weightLbs",
					"added",
					"time",
					"distance",
					"speed",
					"incline",
				].some((f) => typed(set[f])),
			removed: Boolean(set.removed),
		});
	}
	return rows;
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Every logged set of a lift. */
export function setsNamed(workouts, name) {
	const key = (n) => canonicalExerciseName(n).trim().toLowerCase();
	return (workouts ?? [])
		.flatMap((w) => w.exerciseSets ?? [])
		.filter((s) => key(s.exerciseName) === key(name));
}

/** Every weight in saved sets, in lbs. */
const weightsIn = (sets) =>
	(sets ?? [])
		.flatMap((s) => [s.addedWeightLbs, s.weightLbs])
		.filter((w) => w != null);

/**
 * Form state → API sets. Only ticked sets are saved (deleted ones never), using last time's numbers
 * where nothing was typed. A bodyweight set saves body weight plus its extra.
 * `lastSetsFor(name)` gives last time's sets; `bodyWeightLbs` the weigh-in;
 * `workouts` every logged one, so matching an old weight in kg saves its lbs.
 */
export function exercisesToPayload(
	exercises,
	unit = "lbs",
	{ lastSetsFor = () => [], bodyWeightLbs = null, workouts = [] } = {},
) {
	return exercises
		.filter((ex) => ex.exerciseName.trim())
		.map((ex) => {
			const name = ex.exerciseName.trim();
			const last = lastSetsFor(name) ?? [];
			const kind = exerciseKind(ex, last);
			const known =
				unit === "kg"
					? [
							...(ex.loggedLbs ?? []),
							...weightsIn(last),
							...weightsIn(setsNamed(workouts, name)),
						]
					: [];
			const ticked = setRows(ex, last, unit).filter(
				(row) => row.ticked && !row.removed,
			);
			if (kind === "time" || kind === "distance") {
				const dUnit = distanceUnit(name, unit);
				const addedOn = hasAddedWeight(ex, last);
				const walk = kind === "distance" && isInclineWalk(name);
				const sets = ticked.map((row, i) => {
					const set = { setNumber: i + 1, reps: 0, weightLbs: 0 };
					if (kind === "distance")
						set.distanceMeters = walk
							? workOutWalk(row.value, dUnit).meters
							: toMeters(row.value.distance, dUnit);
					set.durationSeconds = digitsToSeconds(row.value.time);
					if (walk) {
						const incline = parseFloat(row.value.incline);
						set.inclinePercent = Number.isFinite(incline) ? incline : null;
					}
					if (kind === "time") {
						const added = fromDisplay(row.value.added, unit, known) || 0;
						set.addedWeightLbs = addedOn && added > 0 ? added : null;
					}
					return set;
				});
				return { exerciseName: name, sets };
			}
			const bodyweight = isBodyweightExercise(ex, last);
			const sets = ticked.map((row, i) => {
				const reps = parseInt(row.value.reps) || 0;
				if (!bodyweight) {
					return {
						setNumber: i + 1,
						reps,
						weightLbs: fromDisplay(row.value.weightLbs, unit, known) || 0,
					};
				}
				const added = fromDisplay(row.value.added, unit, known) || 0;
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
