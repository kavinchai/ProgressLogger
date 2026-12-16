// Existing lift names a typed exercise name may refer to ("lat pull down" →
// "Lat Pulldowns"), from GET /workouts/exercise-matches. The backend decides
// what counts as the same lift; this caches answers per name and remembers
// names the user chose to keep as typed.
import api from "../api";
import useNetworkStore from "../store/networkStore";
import { readJSON, writeJSON } from "./storage";

const EMPTY = { exact: null, same: [], possible: [] };
const KEPT_KEY = "exerciseNames.kept";
const cache = new Map();

export function fetchMatches(name) {
	const key = name?.trim();
	if (!key || useNetworkStore.getState().offline) return Promise.resolve(EMPTY);
	if (!cache.has(key)) {
		cache.set(
			key,
			api
				// Saving a workout waits for this, so not for long.
				.get("/workouts/exercise-matches", {
					params: { name: key },
					timeout: 3000,
				})
				.then(({ data }) => ({
					exact: data?.exact ?? null,
					same: Array.isArray(data?.same) ? data.same : [],
					possible: Array.isArray(data?.possible) ? data.possible : [],
				}))
				.catch(() => {
					cache.delete(key);
					return EMPTY;
				}),
		);
	}
	return cache.get(key);
}

export function clearMatchCache() {
	cache.clear();
}

function loadKept() {
	const saved = readJSON(KEPT_KEY, []);
	return new Set(Array.isArray(saved) ? saved : []);
}

/** True if the user chose to keep this exact name instead of a suggestion. */
export function isKept(name) {
	return loadKept().has(name.trim().toLowerCase());
}

export function keepName(name) {
	const kept = loadKept();
	kept.add(name.trim().toLowerCase());
	writeJSON(KEPT_KEY, [...kept]);
}

/** The existing lift to suggest for a typed name, or null (none for a name already in use). */
export function suggestionFor(name, matches) {
	const top = matches?.same?.[0];
	if (!top || matches.exact || !name?.trim() || top.name === name.trim())
		return null;
	return isKept(name) ? null : top;
}

const KIND_PREFIX = { time: "Time · ", distance: "Distance · " };

/**
 * "Used 31 times" (with "Time · " or "Distance · " in front for a hold or a
 * run), or "2 lifters" for a name only others use.
 */
export function usageLabel(match, kind = "lift") {
	if (match.yourSessions > 0)
		return `${KIND_PREFIX[kind] ?? ""}Used ${match.yourSessions} time${match.yourSessions === 1 ? "" : "s"}`;
	return `${match.lifters} lifter${match.lifters === 1 ? "" : "s"}`;
}
