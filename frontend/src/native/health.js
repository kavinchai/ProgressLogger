// Apple Health import for the iOS app. Reads daily steps and body weight
// through the app's own HealthImport plugin (ios/App/App/HealthImportPlugin.swift)
// and saves them through the normal steps and weight endpoints.
import { Capacitor, registerPlugin } from "@capacitor/core";
import api from "../api";
import { refreshEndpoint } from "../hooks/useFetch";
import useAuthStore from "../store/authStore";
import { planHealthWrites } from "../utils/health";
import { readString, remove, writeString } from "../utils/storage";

const HealthImport = registerPlugin("HealthImport");

const CONNECTED_KEY = "progresslog-health-connected";
const SYNCED_KEY = "progresslog-health-synced";
const AUTO_STEPS_KEY = "progresslog-health-auto-steps";
const FIRST_IMPORT_DAYS = 30;

// Storage that's unavailable (private mode) just means nothing is remembered.
const read = readString;
const write = writeString;

// The connection belongs to whoever connected it: forget it on logout or a
// change of account, so the next person's auto-sync can't import this
// phone owner's Health data into their account.
useAuthStore.subscribe((state, prev) => {
	if (!state.authenticated || state.username !== prev.username) {
		[CONNECTED_KEY, SYNCED_KEY, AUTO_STEPS_KEY].forEach(remove);
	}
});

export function isHealthSupported() {
	return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
}

export function isHealthConnected() {
	return read(CONNECTED_KEY) === "true";
}

export function lastHealthSync() {
	return read(SYNCED_KEY);
}

/** Whether steps update from Apple Health each time the app opens. Off until turned on. */
export function isAutoStepsOn() {
	return read(AUTO_STEPS_KEY) === "true";
}

export function setAutoSteps(on) {
	write(AUTO_STEPS_KEY, on ? "true" : "false");
}

/**
 * Imports the last `days` days of steps and, unless `weights` is false, body
 * weight. Returns how many days of each were written.
 */
export async function syncHealth(days, { weights = true } = {}) {
	const [steps, weightDays, existingSteps, existingWeights] = await Promise.all(
		[
			HealthImport.dailySteps({ days }),
			weights ? HealthImport.dailyWeights({ days }) : { days: [] },
			api.get("/steps"),
			weights ? api.get("/weight") : { data: [] },
		],
	);

	const plan = planHealthWrites({
		healthSteps: steps.days,
		healthWeights: weightDays.days,
		existingSteps: existingSteps.data,
		existingWeights: existingWeights.data,
	});

	for (const s of plan.steps) await api.post("/steps", s);
	for (const w of plan.weights) await api.post("/weight", w);

	refreshEndpoint("/steps");
	if (weights) refreshEndpoint("/weight");
	write(SYNCED_KEY, new Date().toISOString());
	return { steps: plan.steps.length, weights: plan.weights.length };
}

/** Asks for read access, imports the last 30 days and remembers the choice. */
export async function connectHealth() {
	const { available } = await HealthImport.isAvailable();
	if (!available) {
		throw new Error("Apple Health is not available on this device.");
	}
	await HealthImport.requestAuthorization();
	const result = await syncHealth(FIRST_IMPORT_DAYS);
	write(CONNECTED_KEY, "true");
	return result;
}
