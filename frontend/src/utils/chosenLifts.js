// Saved "Choose Lifts" selections and lift ordering, shared by Strength and Community.
import { readJSON, writeJSON } from "./storage";

export function loadChosen(storageKey) {
	const saved = readJSON(storageKey, null);
	return Array.isArray(saved) ? saved : null;
}

export function saveChosen(storageKey, names) {
	writeJSON(storageKey, names);
}

export function sortLifts(lifts, sortKey) {
	const list = [...lifts];
	if (sortKey === "az")
		return list.sort((a, b) => a.name.localeCompare(b.name));
	if (sortKey === "change")
		return list.sort(
			(a, b) =>
				(b.change ?? -Infinity) - (a.change ?? -Infinity) ||
				a.name.localeCompare(b.name),
		);
	return list.sort(
		(a, b) =>
			b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name),
	);
}
