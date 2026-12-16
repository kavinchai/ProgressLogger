// Small formatting helpers for the MCP tools' replies.

/** One plain-text MCP tool result. */
export function text(str) {
	return { content: [{ type: "text", text: str }] };
}

const METERS_PER = { mi: 1609.344, km: 1000, m: 1, yd: 0.9144 };

/** A distance in `unit` (mi, km, m or yd) as meters, to one decimal. */
export function toMeters(distance, unit) {
	return Math.round(distance * METERS_PER[unit] * 10) / 10;
}

/** 1664 → "27:44"; 3725 → "1:02:05". */
export function clock(seconds) {
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = String(seconds % 60).padStart(2, "0");
	return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** A lift's reps × weight, a run's distance and time, or a hold's time. */
export function describeSet(s) {
	if (s.distanceMeters != null) {
		// Swims are counted in meters; everything else in miles.
		const distance = /swim/i.test(s.exerciseName ?? "")
			? `${Math.round(s.distanceMeters)} m`
			: `${Math.round((s.distanceMeters / METERS_PER.mi) * 100) / 100} mi`;
		return `${distance}${s.durationSeconds != null ? ` in ${clock(s.durationSeconds)}` : ""}${s.inclinePercent != null ? ` at ${Number(s.inclinePercent)}% incline` : ""}`;
	}
	if (s.durationSeconds != null) {
		const added = Number(s.addedWeightLbs) || 0;
		return `${clock(s.durationSeconds)} hold${added > 0 ? ` +${added} lbs` : ""}`;
	}
	return `${s.reps ?? 0} reps @ ${s.weightLbs ?? 0} lbs`;
}

/** "• Squat: 5 reps @ 225 lbs, …" — one line per exercise, in first-seen order. */
/**
 * A set as the API saves it. Runs and holds carry 0 reps and 0 lbs; a
 * distance is sent in meters.
 */
export function toSetPayload(s) {
	return {
		setNumber: s.setNumber,
		reps: s.reps ?? 0,
		weightLbs: s.weightLbs ?? 0,
		...(s.distance != null && {
			distanceMeters: toMeters(s.distance, s.distanceUnit ?? "mi"),
		}),
		...(s.durationSeconds != null && { durationSeconds: s.durationSeconds }),
		...(s.addedWeightLbs != null && { addedWeightLbs: s.addedWeightLbs }),
		...(s.inclinePercent != null && { inclinePercent: s.inclinePercent }),
	};
}

/** Names of exercises with a set that has no reps, distance or time. */
export function exercisesMissingNumbers(exercises) {
	return exercises
		.filter((e) =>
			e.sets.some(
				(s) =>
					s.reps == null && s.distance == null && s.durationSeconds == null,
			),
		)
		.map((e) => e.exerciseName);
}

/** One line of get_personal_records: a lift, a longest hold, or a run's best times. */
export function prLine(pr) {
	const when = pr.achievedDate ? ` (${pr.achievedDate})` : "";
	if (pr.kind === "time") {
		const added = Number(pr.addedWeightLbs) || 0;
		return `• ${pr.exerciseName}: longest hold ${clock(pr.durationSeconds)}${added > 0 ? ` +${added} lbs` : ""}${when}`;
	}
	if (pr.kind === "distance") {
		const bests = [
			["Mile", pr.mileSeconds],
			["5K", pr.fiveKSeconds],
			["10K", pr.tenKSeconds],
		]
			.filter(([, sec]) => sec != null)
			.map(([label, sec]) => `${label} ${clock(sec)}`);
		// No date: each distance's best can come from a different run.
		return `• ${pr.exerciseName}: best ${bests.join(", ")}`;
	}
	return `• ${pr.exerciseName}: ${parseFloat(pr.maxWeightLbs)} lbs × ${pr.setCount} set${pr.setCount === 1 ? "" : "s"} (top set ${pr.maxRepsInSet} reps${pr.achievedDate ? `, ${pr.achievedDate}` : ""})`;
}

export function exerciseLines(sets, indent = "") {
	const grouped = new Map();
	for (const s of sets ?? []) {
		if (!grouped.has(s.exerciseName)) grouped.set(s.exerciseName, []);
		grouped.get(s.exerciseName).push(s);
	}
	return [...grouped].map(
		([name, list]) => `${indent}• ${name}: ${list.map(describeSet).join(", ")}`,
	);
}

function localDate(d) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Today as YYYY-MM-DD in the user's time zone (the connector URL's `tz`), so
 * "today" doesn't flip at the server's midnight. Without a usable zone, the
 * server's own date.
 */
export function todayIn(timeZone, now = new Date()) {
	if (!timeZone) return localDate(now);
	try {
		// en-CA formats dates as YYYY-MM-DD.
		return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
	} catch {
		return localDate(now);
	}
}
