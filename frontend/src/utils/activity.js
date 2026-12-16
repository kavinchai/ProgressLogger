// Runs, walks, swims and timed holds: what kind an exercise is, its units,
// and typing times as digits ("2744" → 27:44).

/** "lift" (weight × reps), "time" (a hold) or "distance" (a run, walk, swim). */
export const KINDS = [
	{ value: "lift", label: "Weights" },
	{ value: "time", label: "Timer" },
	{ value: "distance", label: "Distance" },
];

const VERB_FORMS = {
	ran: "run",
	running: "run",
	runs: "run",
	jogging: "jog",
	jogged: "jog",
	walked: "walk",
	walking: "walk",
	swam: "swim",
	swimming: "swim",
	biked: "bike",
	biking: "bike",
	cycling: "bike",
	hiked: "hike",
	hiking: "hike",
	rowing: "row",
	rowed: "row",
};

const words = (name) =>
	(name ?? "")
		.toLowerCase()
		.split(/[^a-z-]+/)
		.filter(Boolean)
		.map((w) => VERB_FORMS[w] ?? w);

const DISTANCE_WORDS = new Set([
	"run",
	"jog",
	"walk",
	"swim",
	"bike",
	"hike",
	"ride",
]);
const TIME_PHRASES = [
	"plank",
	"dead hang",
	"wall sit",
	"l-sit",
	"hollow hold",
	"jump rope",
];

// Words that can sit beside a run's name without making it a lift.
const DISTANCE_EXTRAS = new Set([
	"treadmill",
	"trail",
	"easy",
	"long",
	"tempo",
	"outdoor",
	"indoor",
	"pool",
	"hill",
	"incline",
]);

/**
 * The kind a name suggests: Run, Treadmill Run → distance; Plank → time;
 * anything else → lift ("Walking Lunges" is a lift, not a walk).
 */
export function guessKind(name) {
	// "Run 3 miles 27:44" is guessed from "Run".
	const w = words(splitActivityName(name)?.name ?? name);
	const distance =
		w.join(" ") === "row" ||
		(w.some((x) => DISTANCE_WORDS.has(x)) &&
			w.every((x) => DISTANCE_WORDS.has(x) || DISTANCE_EXTRAS.has(x)));
	if (distance) return "distance";
	const joined = w.join(" ");
	if (TIME_PHRASES.some((p) => joined.includes(p))) return "time";
	return "lift";
}

/** The kind last time's sets were logged as, or null with none. */
export function kindOfSets(sets) {
	if (!sets?.length) return null;
	const distance = sets.filter((s) => s.distanceMeters != null).length;
	const time = sets.filter(
		(s) => s.distanceMeters == null && s.durationSeconds != null,
	).length;
	if (distance * 2 > sets.length) return "distance";
	if (time * 2 > sets.length) return "time";
	return "lift";
}

/**
 * Chosen in the sheet, else as last time, else guessed from the name. An
 * incline walk is always a distance, even after one logged with only a time.
 */
export function exerciseKind({ kind, exerciseName }, lastSets = []) {
	if (kind) return kind;
	if (isInclineWalk(exerciseName)) return "distance";
	return kindOfSets(lastSets) ?? guessKind(exerciseName);
}

/** True for runs and jogs: the only activity on the Runs boards and with run PRs. */
export function isRun(name) {
	return words(name).some((w) => w === "run" || w === "jog");
}

const METERS_PER = { mi: 1609.344, km: 1000, m: 1, yd: 0.9144 };

/** Swims in yards (lbs) or meters (kg); everything else in miles or km. */
export function distanceUnit(name, weightUnit) {
	const swim = words(name).includes("swim");
	if (weightUnit === "kg") return swim ? "m" : "km";
	return swim ? "yd" : "mi";
}

export function toMeters(value, unit) {
	const n = parseFloat(value);
	return Number.isFinite(n) ? Math.round(n * METERS_PER[unit] * 10) / 10 : null;
}

/** Meters in `unit`, to 2 decimals for mi/km and whole for m/yd. */
export function fromMeters(meters, unit) {
	const v = Number(meters) / METERS_PER[unit];
	return unit === "m" || unit === "yd"
		? Math.round(v)
		: Math.round(v * 100) / 100;
}

// ── Times typed as digits, filled in from the right like a timer ─────────────

/** "2744" → "27:44", "130" → "1:30", "10230" → "1:02:30", "" → "". */
export function formatDigits(digits) {
	const d = String(digits ?? "").replace(/\D/g, "");
	if (!d) return "";
	const s = d.slice(-2).padStart(2, "0");
	const rest = d.slice(0, -2);
	const m = rest.slice(-2) || "0";
	const h = rest.slice(0, -2);
	return h ? `${Number(h)}:${m.padStart(2, "0")}:${s}` : `${Number(m)}:${s}`;
}

export function digitsToSeconds(digits) {
	const d = String(digits ?? "").replace(/\D/g, "");
	if (!d) return null;
	const s = Number(d.slice(-2));
	const m = Number(d.slice(-4, -2) || 0);
	const h = Number(d.slice(0, -4) || 0);
	return h * 3600 + m * 60 + s;
}

export function secondsToDigits(seconds) {
	if (seconds == null) return "";
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = String(seconds % 60).padStart(2, "0");
	if (h) return `${h}${String(m).padStart(2, "0")}${s}`;
	return m ? `${m}${s}` : String(seconds % 60);
}

/** 1664 → "27:44"; 3725 → "1:02:05". */
export function clock(seconds) {
	return seconds == null ? "—" : formatDigits(secondsToDigits(seconds));
}

/** "9:15/mi" for a timed distance; null without both. */
export function paceLabel(meters, seconds, unit) {
	const per = unit === "km" || unit === "m" ? "km" : "mi";
	if (!meters || !seconds) return null;
	return `${clock(Math.round((seconds * METERS_PER[per]) / meters))}/${per}`;
}

// ── Incline walks: time, incline and speed, as a treadmill shows them ────────

/** True for a walk on an incline ("Incline Treadmill Walk", not "Incline Walking Lunges"). */
export function isInclineWalk(name) {
	const w = words(name);
	return (
		w.includes("incline") &&
		w.includes("walk") &&
		guessKind(name) === "distance"
	);
}

export const speedUnit = (dUnit) => (dUnit === "km" ? "km/h" : "mph");

/** "3.0": the average speed in `dUnit` an hour; null without a time. */
export function speedOf(meters, seconds, dUnit, decimals = 1) {
	if (!meters || !seconds) return null;
	return ((meters * 3600) / (METERS_PER[dUnit] * seconds)).toFixed(decimals);
}

const metersAt = (speed, seconds, dUnit) =>
	Math.round((speed * METERS_PER[dUnit] * seconds) / 360) / 10;

/**
 * An incline walk's boxes with the one nobody typed worked out: the distance
 * from a speed, or the speed from a distance. `meters` is null until there's a
 * distance to log.
 */
export function workOutWalk({ time, speed, distance }, dUnit) {
	const seconds = digitsToSeconds(time);
	if (speed) {
		const meters =
			metersAt(parseFloat(speed) || 0, seconds ?? 0, dUnit) || null;
		return {
			meters,
			speed,
			distance: meters ? String(fromMeters(meters, dUnit)) : "",
		};
	}
	const meters = toMeters(distance, dUnit);
	return {
		meters,
		speed: speedOf(meters, seconds, dUnit) ?? "",
		distance: distance ?? "",
	};
}

/**
 * A saved incline walk as form strings: its speed when a round one (3.0, 2.75)
 * gives exactly the saved distance, else its distance.
 */
export function walkToForm(set, dUnit) {
	const { distanceMeters: meters, durationSeconds: seconds } = set;
	const speed = [1, 2]
		.map((decimals) => speedOf(meters, seconds, dUnit, decimals))
		.find((s) => s && metersAt(s, seconds, dUnit) === Number(meters));
	return {
		time: secondsToDigits(seconds),
		incline:
			set.inclinePercent == null ? "" : String(Number(set.inclinePercent)),
		speed: speed ?? "",
		distance: speed || meters == null ? "" : String(fromMeters(meters, dUnit)),
	};
}

/** A run's time over `target` meters at its pace; null if shorter or untimed. */
export function timeOver(meters, seconds, target) {
	if (!meters || !seconds || meters < target) return null;
	return Math.round((seconds * target) / meters);
}

// ── Numbers typed into the name ──────────────────────────────────────────────

const DISTANCE_RE =
	/(\d+(?:\.\d+)?)\s*(miles?|mi|kilometers?|km|k|meters?|m|yards?|yds?)\b/i;
const CLOCK_RE = /\b(\d+):(\d{2})(?::(\d{2}))?\b/;
const TIME_UNIT_RE =
	/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?|s)\b/i;
const UNIT_KEY = (u) => {
	const l = u.toLowerCase();
	if (l.startsWith("y")) return "yd";
	if (l === "m" || l.startsWith("meter")) return "m";
	if (l.startsWith("k")) return "km";
	return "mi";
};
const TIMED_WORDS = new Set([
	"plank",
	"hang",
	"hold",
	"sit",
	"l-sit",
	"rope",
	"elliptical",
	"stairmaster",
]);
// Words that can sit beside an activity ("Side Plank"); any other word makes
// the name a lift ("Walking Lunges 20m"), left as typed.
const SPLIT_EXTRAS = new Set([
	...DISTANCE_EXTRAS,
	"dead",
	"wall",
	"hollow",
	"side",
	"forearm",
	"jump",
	"front",
	"-",
]);
const isDistanceWord = (w) => DISTANCE_WORDS.has(w) || w === "row";
const isActivityName = (name) => {
	const w = words(name);
	const main = (x) => isDistanceWord(x) || TIMED_WORDS.has(x);
	return w.some(main) && w.every((x) => main(x) || SPLIT_EXTRAS.has(x));
};
const FILLER = new Set(["in", "for", "of", "at", ","]);

const cut = (s, m) =>
	(s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).trim();

/**
 * "Run 3 miles 27:44" → { name: "Run", distanceMeters: 4828, durationSeconds:
 * 1664 }; null for a name with nothing to take out. Matches the backend's
 * ActivityNames.split, which saves it this way regardless.
 */
export function splitActivityName(typed) {
	let rest = (typed ?? "").trim();
	let distanceMeters = null;
	let durationSeconds = null;
	let holdSeconds = null;
	const d = rest.match(DISTANCE_RE);
	if (d) {
		distanceMeters = toMeters(d[1], UNIT_KEY(d[2]));
		if (d[2].toLowerCase() === "m") holdSeconds = Math.round(d[1] * 60);
		rest = cut(rest, d);
	}
	const c = rest.match(CLOCK_RE);
	if (c) {
		durationSeconds = c[3]
			? Number(c[1]) * 3600 + Number(c[2]) * 60 + Number(c[3])
			: Number(c[1]) * 60 + Number(c[2]);
		rest = cut(rest, c);
	}
	for (let t = rest.match(TIME_UNIT_RE); t; t = rest.match(TIME_UNIT_RE)) {
		const u = t[2][0].toLowerCase();
		const factor = u === "h" ? 3600 : u === "m" ? 60 : 1;
		durationSeconds = (durationSeconds ?? 0) + Math.round(t[1] * factor);
		rest = cut(rest, t);
	}
	if (distanceMeters == null && durationSeconds == null) return null;
	const name = rest
		.split(/\s+/)
		.filter((w) => w && !FILLER.has(w.toLowerCase()))
		.map((w) => VERB_FORMS[w.toLowerCase()] ?? w)
		.map((w) => w[0].toUpperCase() + w.slice(1))
		.join(" ")
		.replace(/[\s,-]+$/, "");
	if (!name || !isActivityName(name)) return null;
	if (distanceMeters != null && !words(name).some(isDistanceWord)) {
		// A distance on a hold: "Plank 2m" is two minutes; "Plank 3k" makes no sense.
		if (holdSeconds == null) return null;
		durationSeconds = (durationSeconds ?? 0) + holdSeconds;
		distanceMeters = null;
	}
	return { name, distanceMeters, durationSeconds };
}
