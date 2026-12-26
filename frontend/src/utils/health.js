// Turns daily Apple Health readings into the step and weight saves the app
// still needs, so a sync only writes days that are new or changed.

const round1 = (n) => Math.round(n * 10) / 10;

export function planHealthWrites({
	healthSteps,
	healthWeights,
	existingSteps,
	existingWeights,
}) {
	const stepsByDate = new Map(existingSteps.map((s) => [s.logDate, s.steps]));
	const weightByDate = new Map(
		existingWeights.map((w) => [w.logDate, round1(Number(w.weightLbs))]),
	);

	const steps = healthSteps
		// A zero-step day usually means the phone wasn't carried, so it never
		// replaces steps the user entered.
		.filter((d) => d.steps > 0 && stepsByDate.get(d.date) !== d.steps)
		.map((d) => ({ logDate: d.date, steps: d.steps }));

	const weights = healthWeights
		.map((d) => ({ logDate: d.date, weightLbs: round1(d.pounds) }))
		.filter((w) => weightByDate.get(w.logDate) !== w.weightLbs);

	return { steps, weights };
}

/**
 * The weigh-ins an automatic update should save. `known` is what
 * rememberWeighIns kept: a reading already seen isn't brought in again (it may
 * have been deleted), and only a weight the app itself saved from Health is
 * replaced, never one typed or changed by hand.
 */
export function planNewWeights({ healthWeights, existingWeights, known }) {
	return planHealthWrites({
		healthSteps: [],
		healthWeights,
		existingSteps: [],
		existingWeights,
	}).weights.filter(({ logDate, weightLbs }) => {
		const { read, saved } = known[logDate] ?? {};
		if (read === weightLbs) return false;
		const existing = existingWeights.find((w) => w.logDate === logDate);
		return !existing || round1(Number(existing.weightLbs)) === saved;
	});
}

/**
 * Adds an import to `known`: for each day, the weigh-in Health gave (`read`)
 * and the one the app saved from it (`saved`), if it did.
 */
export function rememberWeighIns(known, healthWeights, savedWeights) {
	const next = { ...known };
	for (const { date, pounds } of healthWeights)
		next[date] = { ...next[date], read: round1(pounds) };
	for (const { logDate, weightLbs } of savedWeights)
		next[logDate] = { ...next[logDate], saved: weightLbs };
	return next;
}
