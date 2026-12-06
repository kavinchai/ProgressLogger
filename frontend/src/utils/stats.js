// Merge multiple workout sessions for the same day into one combined entry.
// Each set gets a _sessionId so edits/deletes target the correct session.
export function mergeWorkoutSessions(sessions) {
	if (!sessions.length) return null;
	if (sessions.length === 1) {
		return {
			...sessions[0],
			_sessionCount: 1,
			exerciseSets: (sessions[0].exerciseSets ?? []).map((s) => ({
				...s,
				_sessionId: sessions[0].id,
			})),
		};
	}
	return {
		...sessions[0],
		_sessionCount: sessions.length,
		exerciseSets: sessions.flatMap((s) =>
			(s.exerciseSets ?? []).map((set) => ({ ...set, _sessionId: s.id })),
		),
	};
}

// Builds a flat row for each date combining weight, nutrition, and workout data.
export function buildDayRows(
	dates,
	weightData,
	nutritionData,
	workoutData,
	stepData = [],
) {
	// Index each list by date once (first entry per date wins, like .find).
	const firstByDate = (list) => {
		const map = new Map();
		for (const x of list) if (!map.has(x.logDate)) map.set(x.logDate, x);
		return map;
	};
	const weights = firstByDate(weightData);
	const nutrition = firstByDate(nutritionData);
	const steps = firstByDate(stepData);
	const sessions = new Map();
	for (const x of workoutData) {
		if (!sessions.has(x.sessionDate)) sessions.set(x.sessionDate, []);
		sessions.get(x.sessionDate).push(x);
	}
	return dates.map((date) => {
		const weightEntry = weights.get(date);
		const nutritionEntry = nutrition.get(date);
		const workoutEntry = mergeWorkoutSessions(sessions.get(date) ?? []);
		const stepEntry = steps.get(date);
		const hasMeals = nutritionEntry && (nutritionEntry.meals?.length ?? 0) > 0;
		return {
			date,
			weightEntry,
			nutritionEntry,
			workoutEntry,
			stepEntry,
			weight: weightEntry ? parseFloat(weightEntry.weightLbs) : null,
			calories: hasMeals ? (nutritionEntry.totalCalories ?? null) : null,
			protein: hasMeals ? (nutritionEntry.totalProtein ?? null) : null,
			steps: stepEntry ? stepEntry.steps : null,
			workout: workoutEntry
				? workoutEntry.sessionName
					? workoutEntry.sessionName
					: workoutEntry.exerciseSets?.length > 0
						? new Set(workoutEntry.exerciseSets.map((s) => s.exerciseName))
								.size + " exercises"
						: "logged"
				: null,
		};
	});
}
