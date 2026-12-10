import { useState, useCallback } from "react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import useFetch, { setCached } from "./useFetch";

const GOALS = "/profile/goals";

const DEFAULT_GOALS = {
	calorieTargetTraining: 2600,
	calorieTargetRest: 2000,
	proteinTarget: 180,
};

/** The user's goals (shared cache, saved for offline) and a way to save them. */
export default function useUserProfile() {
	const { data, loading } = useFetch(GOALS);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);
	// Until goals load (or if they can't), the defaults show.
	const goals = Array.isArray(data) ? DEFAULT_GOALS : data;

	const saveGoals = useCallback(async (updated) => {
		setSaving(true);
		setError(null);
		try {
			const res = await api.put(GOALS, updated);
			setCached(GOALS, res.data);
		} catch (err) {
			setError(errorMessage(err, "Failed to save goals"));
			throw err;
		} finally {
			setSaving(false);
		}
	}, []);

	return { goals, loading, saving, error, saveGoals };
}
