import { useCallback, useRef } from "react";
import api from "../api";
import useFetch, { setCached } from "./useFetch";

const ENDPOINT = "/workout-templates";

/**
 * Your workout templates, [{ name, exercises: [names] }], in order.
 * `save(change)` takes a function from the list to the new one, shows it at
 * once, and puts the old one back if saving fails. It replaces them all on the
 * server, so nothing may change them until they're `ready`.
 */
export default function useWorkoutTemplates() {
	const { data, loading, error } = useFetch(ENDPOINT);
	const templates = Array.isArray(data) ? data : [];
	// The latest list, for a change made before the last one is on screen.
	const latest = useRef(templates);
	latest.current = templates;

	const save = useCallback(async (change) => {
		const before = latest.current;
		const show = (list) => {
			latest.current = list;
			setCached(ENDPOINT, list);
		};
		const after = change(before);
		show(after);
		try {
			await api.put(ENDPOINT, { templates: after });
		} catch (ex) {
			show(before);
			throw ex;
		}
	}, []);

	return { templates, ready: !loading && !error, save };
}
