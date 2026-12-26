// What a save that's waiting to upload does to the data on screen: the same
// thing the server will do once it gets there. A change is
// { id, tempId, method, url, params, body }; `tempId` (negative) stands in for
// the id the server will give anything it adds.
import { splitActivityName } from "./activity";

const ID = "(-?\\d+)";
const SLOTS = ["breakfast", "lunch", "dinner"];

const byDate = (key) => (a, b) => a[key].localeCompare(b[key]);

/** The day's entry gets `fields`; a day without one starts from `blank`. */
function upsertDay(list, { tempId, body }, fields, blank = {}) {
	const found = list.find((x) => x.logDate === body.logDate);
	if (found) return list.map((x) => (x === found ? { ...x, ...fields } : x));
	return [
		...list,
		{ id: tempId, logDate: body.logDate, ...blank, ...fields },
	].sort(byDate("logDate"));
}

const removeById = (list, _, id) => list.filter((x) => x.id !== id);

const updateById = (list, id, update) =>
	list.map((x) => (x.id === id ? { ...x, ...update(x) } : x));

// ── Meals ──

const mealFrom = (id, body) => ({
	id,
	mealLabel: body.mealLabel ?? null,
	mealName: body.mealName ?? null,
	restaurant: body.restaurant ?? null,
	calories: body.calories,
	proteinGrams: body.proteinGrams,
});

// Breakfast, Lunch, Dinner, then the rest in the order they were added.
function slotRank(meal) {
	const i = SLOTS.indexOf((meal.mealLabel ?? "").trim().toLowerCase());
	return i === -1 ? SLOTS.length : i;
}

function updateMeals(list, logId, update) {
	return updateById(list, logId, (day) => {
		const meals = update(day.meals).sort((a, b) => slotRank(a) - slotRank(b));
		const sum = (key) => meals.reduce((total, m) => total + m[key], 0);
		return {
			meals,
			totalCalories: sum("calories"),
			totalProtein: sum("proteinGrams"),
		};
	});
}

// ── Workouts ──

/** "Run 3 miles" → Run, and "squat" → the "Squats" already logged. */
export function savedName(typed, sessions) {
	const name = splitActivityName(typed)?.name ?? typed;
	const key = name.toLowerCase();
	const existing = sessions
		.flatMap((s) => s.exerciseSets ?? [])
		.map((s) => s.exerciseName)
		.find((n) => {
			const other = n.toLowerCase();
			return other === key || other === key + "s" || key === other + "s";
		});
	return existing ?? name;
}

function setsFrom({ exerciseName, sets }, change, sessions) {
	const name = savedName(exerciseName, sessions);
	return sets.map((s) => ({
		...s,
		id: `${change.id}-${name}-${s.setNumber}`,
		exerciseName: name,
	}));
}

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

/** `list` with one exercise taken out of one workout. */
export const withoutExercise = (list, sessionId, name) =>
	updateById(list, sessionId, (w) => ({
		exerciseSets: w.exerciseSets.filter((s) => !sameName(s.exerciseName, name)),
	}));

// ── Every save that works offline: [method, url, data it changes, what it does] ──

const CHANGES = [
	[
		"post",
		"/weight",
		"/weight",
		(list, c) => upsertDay(list, c, { weightLbs: c.body.weightLbs }),
	],
	["delete", `/weight/${ID}`, "/weight", removeById],
	[
		"post",
		"/steps",
		"/steps",
		(list, c) => upsertDay(list, c, { steps: c.body.steps }),
	],
	["delete", `/steps/${ID}`, "/steps", removeById],
	[
		"post",
		"/nutrition",
		"/nutrition",
		(list, c) =>
			upsertDay(
				list,
				c,
				{ dayType: c.body.dayType },
				{ totalCalories: 0, totalProtein: 0, meals: [] },
			),
	],
	["delete", `/nutrition/${ID}`, "/nutrition", removeById],
	[
		"post",
		`/nutrition/${ID}/meals`,
		"/nutrition",
		(list, c, logId) =>
			updateMeals(list, logId, (meals) => [
				...meals,
				mealFrom(c.tempId, c.body),
			]),
	],
	[
		"put",
		`/nutrition/${ID}/meals/${ID}`,
		"/nutrition",
		(list, c, logId, mealId) =>
			updateMeals(list, logId, (meals) =>
				meals.map((m) => (m.id === mealId ? mealFrom(mealId, c.body) : m)),
			),
	],
	[
		"delete",
		`/nutrition/${ID}/meals/${ID}`,
		"/nutrition",
		(list, c, logId, mealId) =>
			updateMeals(list, logId, (meals) => removeById(meals, c, mealId)),
	],
	[
		"post",
		"/workouts",
		"/workouts",
		(list, c) =>
			[
				...list,
				{
					id: c.tempId,
					sessionDate: c.body.sessionDate,
					sessionName: c.body.sessionName ?? null,
					exerciseSets: (c.body.exercises ?? []).flatMap((ex) =>
						setsFrom(ex, c, list),
					),
				},
			].sort(byDate("sessionDate")),
	],
	["delete", `/workouts/${ID}`, "/workouts", removeById],
	[
		"patch",
		`/workouts/${ID}/name`,
		"/workouts",
		(list, c, id) =>
			updateById(list, id, () => ({ sessionName: c.body.sessionName })),
	],
	[
		"post",
		`/workouts/${ID}/exercises`,
		"/workouts",
		(list, c, id) => {
			const { exerciseName, renamedFrom } = c.body;
			if (renamedFrom) list = withoutExercise(list, id, renamedFrom);
			const sets = setsFrom(c.body, c, list);
			const name = savedName(exerciseName, list);
			return updateById(list, id, (w) => ({
				exerciseSets: [
					...w.exerciseSets.filter((s) => !sameName(s.exerciseName, name)),
					...sets,
				],
			}));
		},
	],
	[
		"delete",
		`/workouts/${ID}/exercises`,
		"/workouts",
		(list, c, id) => withoutExercise(list, id, c.params.name),
	],
	[
		"put",
		"/workout-templates",
		"/workout-templates",
		(_, c) => c.body.templates,
	],
].map(([method, url, data, apply]) => ({
	method,
	pattern: new RegExp(`^${url}$`),
	data,
	apply,
}));

const find = (method, url) =>
	CHANGES.find((c) => c.method === method && c.pattern.test(url));

/** The data a save changes ("/weight"…), or null when it can't wait offline. */
export function dataFor(method, url) {
	return find(method, url)?.data ?? null;
}

/** `list` as it will be once the change is uploaded. */
export function applyChange(list, change) {
	const { pattern, apply } = find(change.method, change.url);
	const ids = change.url.match(pattern).slice(1).map(Number);
	return apply(list, change, ...ids);
}

/** `data` from `endpoint` with every waiting change made to it. */
export function withChanges(endpoint, data, changes) {
	if (!Array.isArray(data)) return data;
	return changes
		.filter((c) => dataFor(c.method, c.url) === endpoint)
		.reduce(applyChange, data);
}
