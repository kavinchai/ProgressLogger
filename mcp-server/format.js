// Small formatting helpers for the MCP tools' replies.

/** One plain-text MCP tool result. */
export function text(str) {
	return { content: [{ type: "text", text: str }] };
}

// Only lifts are tracked; every set is reps × weight.
export function describeSet(s) {
	return `${s.reps ?? 0} reps @ ${s.weightLbs ?? 0} lbs`;
}

/** "• Squat: 5 reps @ 225 lbs, …" — one line per exercise, in first-seen order. */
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
