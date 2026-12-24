// Sets entered in the workout sheet but not saved yet, kept on the phone so
// closing the sheet (or the app) doesn't lose them. One per person and day for
// a new workout, and one for an exercise being added to a workout.
import { readJSON, remove, writeJSON } from "./storage";

const keyFor = (username, { date, isAdding }) =>
	`workout.draft:${username}:${date}:${isAdding ? "exercise" : "workout"}`;

/** What was kept for that day, or null. Weights typed in the other unit don't count. */
export function readDraft(username, { date, isAdding, unit }) {
	const saved = readJSON(keyFor(username, { date, isAdding }), null);
	return saved?.unit === unit ? saved : null;
}

/** draft: { date, isAdding, unit, sessionName, exercises } */
export function writeDraft(username, draft) {
	writeJSON(keyFor(username, draft), draft);
}

export function removeDraft(username, day) {
	remove(keyFor(username, day));
}
