import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
	DEFAULT_RESTAURANT,
	describeMeal,
	planMealWrite,
	restaurantOrDefault,
} from "./mealSlots.js";
import { planExerciseNames } from "./nameMatches.js";
import {
	exerciseLines,
	exercisesMissingNumbers,
	describeSet,
	prLine,
	text,
	todayIn,
	toSetPayload,
} from "./format.js";

// ── Config ──────────────────────────────────────────────────────────────────

const API_BASE = process.env.PROGRESSLOG_API_URL ?? "http://localhost:8080/api";
// Default/fallback API key (single-user env-var mode, e.g. kavinchai's Railway deployment).
// Per-request keys via ?apiKey= query param take precedence and enable multi-user support.
const DEFAULT_API_KEY = process.env.PROGRESSLOG_API_KEY;
const PORT = parseInt(process.env.PORT ?? "3100", 10);

/** Resolve the API key for a given request.
 *  Priority: ?apiKey= query param → X-API-Key header → PROGRESSLOG_API_KEY env var */
function resolveApiKey(req) {
	return (
		req.query?.apiKey || req.headers["x-api-key"] || DEFAULT_API_KEY || null
	);
}

// ── API helper ──────────────────────────────────────────────────────────────

function makeApi(apiKey) {
	return async function api(method, path, body) {
		const opts = {
			method,
			headers: {
				"X-API-Key": apiKey,
				"Content-Type": "application/json",
			},
		};
		if (body !== undefined) opts.body = JSON.stringify(body);

		const res = await fetch(`${API_BASE}${path}`, opts);
		const text = await res.text();
		if (!res.ok) {
			throw new Error(
				`Progress Logger API ${method} ${path} → ${res.status}: ${text}`,
			);
		}
		return text ? JSON.parse(text) : null;
	};
}

const DEDUP_TTL_MS = parseInt(process.env.MCP_DEDUP_TTL_MS ?? "30000", 10);
const recentCalls = new Map();

function canonicalize(value) {
	if (Array.isArray(value)) return value.map(canonicalize);
	if (value && typeof value === "object") {
		return Object.keys(value)
			.sort()
			.reduce((acc, k) => {
				acc[k] = canonicalize(value[k]);
				return acc;
			}, {});
	}
	return value;
}

function pruneRecentCalls(now) {
	for (const [k, v] of recentCalls) {
		if (v.expiresAt <= now) recentCalls.delete(k);
	}
}

function withDedup(apiKey, toolName, handler) {
	return async (args) => {
		const now = Date.now();
		pruneRecentCalls(now);
		const key = JSON.stringify([apiKey, toolName, canonicalize(args)]);
		const cached = recentCalls.get(key);
		if (cached) {
			console.log(
				`[dedup] replaying ${toolName} (cached ${Math.round((now - cached.storedAt) / 1000)}s ago)`,
			);
			return cached.result;
		}
		const result = await handler(args);
		recentCalls.set(key, {
			result,
			storedAt: now,
			expiresAt: now + DEDUP_TTL_MS,
		});
		return result;
	};
}

// ── MCP Server factory ─────────────────────────────────────────────────────
// Each session needs its own McpServer instance because the SDK only allows
// one transport per server.

// `tz` is the user's time zone from the connector URL (?tz=), for "today".
// One set as Claude sends it: a lift's reps and weight, a run's distance and
// time, or a hold's time and added weight.
const setSchema = z.object({
	setNumber: z
		.number()
		.int()
		.positive()
		.describe("Set number starting from 1"),
	reps: z
		.number()
		.int()
		.min(0)
		.optional()
		.describe("Reps performed (lifts)"),
	weightLbs: z
		.number()
		.min(0)
		.optional()
		.describe("Weight in pounds (lifts)"),
	distance: z
		.number()
		.positive()
		.optional()
		.describe("Distance (runs, walks, swims, rides)"),
	distanceUnit: z
		.enum(["mi", "km", "m", "yd"])
		.optional()
		.describe("Unit of distance; defaults to mi"),
	durationSeconds: z
		.number()
		.int()
		.positive()
		.optional()
		.describe("A run's time or a hold's length, in seconds"),
	addedWeightLbs: z
		.number()
		.min(0)
		.optional()
		.describe("Weight added to a timed hold (a plate on a plank)"),
	inclinePercent: z
		.number()
		.min(0)
		.max(100)
		.optional()
		.describe("An incline walk's treadmill incline, in percent"),
});

function missingNumbersMessage(names) {
	return `Nothing saved — every set needs reps (lifts), a distance (runs, walks, swims) or a time (holds). Check: ${names.join(", ")}.`;
}

function createMcpServer(apiKey, tz) {
	const api = makeApi(apiKey);
	const todayStr = () => todayIn(tz);

	async function logExercisesToDate(date, sessionName, exercises) {
		const existing = await api(
			"GET",
			`/workouts?date=${encodeURIComponent(date)}`,
		);
		if (existing.length > 0) {
			const sessionId = existing[0].id;
			let result;
			for (const exercise of exercises) {
				result = await api(
					"POST",
					`/workouts/${sessionId}/exercises`,
					exercise,
				);
			}
			return result ?? (await api("GET", `/workouts/${sessionId}`));
		}
		const session = await api("POST", "/workouts", {
			sessionDate: date,
			sessionName: sessionName ?? null,
			exercises,
		});
		// Like the app: the day's first workout turns a rest day into training.
		try {
			const day = (await api("GET", "/nutrition")).find(
				(l) => l.logDate === date,
			);
			if (day?.dayType === "rest") {
				await api("POST", "/nutrition", { logDate: date, dayType: "training" });
			}
		} catch {
			// The workout is saved; the day type can be switched by hand.
		}
		return session;
	}

	// A day is for rest until it has a workout.
	async function defaultDayType(date) {
		const workouts = await api(
			"GET",
			`/workouts?date=${encodeURIComponent(date)}`,
		);
		return workouts.length > 0 ? "training" : "rest";
	}

	const mcp = new McpServer(
		{ name: "progresslog", version: "1.0.0" },
		{ capabilities: { tools: {} } },
	);

	// ── Tool: log_weight ──────────────────────────────────────────────────────

	mcp.tool(
		"log_weight",
		"Log body weight for a given date. Call this when the user mentions their weight.",
		{
			weightLbs: z.number().positive().describe("Weight in pounds"),
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
		},
		withDedup(apiKey, "log_weight", async ({ weightLbs, date }) => {
			const result = await api("POST", "/weight", {
				logDate: date ?? todayStr(),
				weightLbs,
			});
			return text(
				`Logged weight: ${result.weightLbs} lbs on ${result.logDate}`,
			);
		}),
	);

	// ── Tool: log_workout ─────────────────────────────────────────────────────

	mcp.tool(
		"log_workout",
		`Log a workout session: lifts (reps and weight), runs, walks, swims and rides (distance, and time if given), and timed holds like planks or dead hangs (time, plus addedWeightLbs for a weighted hold).
Keep numbers out of the name: "I ran 3 miles in 27:44" is exerciseName "Run" with distance 3, distanceUnit "mi", durationSeconds 1664 — never "Run 3 miles".
Names are matched to the lifts the user already logs: a clear spelling variant is saved under the existing name (e.g. "lat pull down" → "Lat Pulldowns"). If a name is ambiguous, nothing is logged and the result lists the options — ask the user which they meant, then call again with that exact name (or put the name in keepNames if it's a new lift).
Examples:
  "5x5 bench press at 135 lbs" → exercises: [{ exerciseName: "Bench Press", sets: [{setNumber:1,reps:5,weightLbs:135}, ...] }]
  "3 sets of 10 squats at 185 lbs" → exercises: [{ exerciseName: "Squat", sets: [{setNumber:1,reps:10,weightLbs:185}, ...] }]
  "ran a 5k in 26:10" → exercises: [{ exerciseName: "Run", sets: [{setNumber:1,distance:5,distanceUnit:"km",durationSeconds:1570}] }]
  "plank 1 minute with a 25 lb plate" → exercises: [{ exerciseName: "Plank", sets: [{setNumber:1,durationSeconds:60,addedWeightLbs:25}] }]
  "incline walk, 25 min at 3 mph and 12% incline" → exercises: [{ exerciseName: "Incline Walk", sets: [{setNumber:1,distance:1.25,durationSeconds:1500,inclinePercent:12}] }] (the speed is saved as distance = speed × time)`,
		{
			sessionName: z
				.string()
				.optional()
				.describe(
					'Optional label for the session, e.g. "Push Day", "Pull Day", "Legs".',
				),
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
			exercises: z
				.array(
					z.object({
						exerciseName: z
							.string()
							.describe(
								'Plain name of the exercise, e.g. "Bench Press", "Run", "Plank" — no numbers in it',
							),
						sets: z
							.array(
								setSchema,
							)
							.describe("Array of sets for this exercise"),
					}),
				)
				.min(1)
				.describe("Array of exercises performed"),
			keepNames: z
				.array(z.string())
				.optional()
				.describe(
					"Exercise names the user confirmed are new lifts — logged exactly as given, without matching to existing names.",
				),
		},
		withDedup(
			apiKey,
			"log_workout",
			async ({ sessionName, date, exercises, keepNames }) => {
				const targetDate = date ?? todayStr();
				const missing = exercisesMissingNumbers(exercises);
				if (missing.length) return text(missingNumbersMessage(missing));

				// Point each name at the lift the user already logs, or ask first.
				const typedNames = [...new Set(exercises.map((e) => e.exerciseName))];
				const matchesByName = Object.fromEntries(
					await Promise.all(
						typedNames.map(async (name) => [
							name,
							await api(
								"GET",
								`/workouts/exercise-matches?name=${encodeURIComponent(name)}`,
							).catch(() => ({})),
						]),
					),
				);
				const plan = planExerciseNames(typedNames, matchesByName, keepNames);
				if (plan.ask.length > 0) {
					const lines = plan.ask.map(
						(a) =>
							`• "${a.name}" could be ${a.options.map((o) => `"${o}"`).join(" or ")}`,
					);
					return text(
						`Nothing logged yet — some names match more than one existing lift:\n${lines.join("\n")}\nAsk the user which they meant (or whether it's a new lift), then call log_workout again with the exact name, or list a new lift in keepNames.`,
					);
				}

				const mappedExercises = exercises.map((e) => ({
					exerciseName: plan.names[e.exerciseName],
					sets: e.sets.map(toSetPayload),
				}));

				const result = await logExercisesToDate(
					targetDate,
					sessionName ?? null,
					mappedExercises,
				);

				// As saved: the server names activities plainly ("Running" → "Run").
				const summary = exerciseLines(result.exerciseSets).join("\n");
				const renamedNote = plan.renamed.length
					? `\n(Used existing names: ${plan.renamed.map((r) => `"${r.from}" → ${r.to}`).join(", ")})`
					: "";

				return text(
					`Logged on ${result.sessionDate}. That day's workout${result.sessionName ? ` "${result.sessionName}"` : ""} now has:\n${summary}${renamedNote}`,
				);
			},
		),
	);

	// ── Tool: get_workout_by_date ─────────────────────────────────────────────

	mcp.tool(
		"get_workout_by_date",
		"Look up a workout session by date. Returns the session ID and full exercise details needed to retroactively edit a past session. Call this before edit_workout when the user wants to change a session from a specific date.",
		{
			date: z.string().describe("Date to look up in YYYY-MM-DD format"),
		},
		async ({ date }) => {
			const sessions = await api(
				"GET",
				`/workouts?date=${encodeURIComponent(date)}`,
			);
			if (!sessions.length) {
				return text(`No workout found for ${date}.`);
			}
			const session = sessions[0];
			const lines = exerciseLines(session.exerciseSets, "  ");
			const header = `Workout on ${session.sessionDate}${session.sessionName ? ` — "${session.sessionName}"` : ""} [session ID: ${session.id}]`;
			return text(`${header}\n${lines.join("\n") || "  No exercises logged"}`);
		},
	);

	// ── Tool: edit_workout ─────────────────────────────────────────────────────

	mcp.tool(
		"edit_workout",
		"Edit/update an existing workout session — replace its exercises and sets entirely, or rename it. Use get_workout_by_date or get_today_summary first to find the session ID. Preserves the original session date automatically. Send every exercise back with all its numbers, including a run's distance and time, an incline walk's incline, or a hold's time and added weight, or they are lost.",
		{
			sessionId: z
				.number()
				.int()
				.positive()
				.describe(
					"The workout session ID to update (get from get_workout_by_date or get_today_summary)",
				),
			sessionName: z.string().optional().describe("New name for the session"),
			exercises: z
				.array(
					z.object({
						exerciseName: z.string().describe("Name of the exercise"),
						sets: z
							.array(
								setSchema,
							)
							.describe("Array of sets for this exercise"),
					}),
				)
				.describe(
					"Complete list of exercises — replaces all existing exercises",
				),
		},
		async ({ sessionId, sessionName, exercises }) => {
			const missing = exercisesMissingNumbers(exercises);
			if (missing.length) return text(missingNumbersMessage(missing));
			const existing = await api("GET", `/workouts/${sessionId}`);
			const result = await api("PUT", `/workouts/${sessionId}`, {
				sessionDate: existing.sessionDate,
				sessionName: sessionName ?? null,
				exercises: exercises.map((e) => ({
					exerciseName: e.exerciseName,
					sets: e.sets.map(toSetPayload),
				})),
			});

			const lines = exerciseLines(result.exerciseSets);

			return text(
				`Updated workout${result.sessionName ? ` "${result.sessionName}"` : ""} (ID: ${result.id}):\n${lines.join("\n")}`,
			);
		},
	);

	// ── Tool: delete_workout ──────────────────────────────────────────────────

	mcp.tool(
		"delete_workout",
		"Delete an entire workout session. Use get_today_summary first to find the session ID.",
		{
			sessionId: z
				.number()
				.int()
				.positive()
				.describe("The workout session ID to delete"),
		},
		async ({ sessionId }) => {
			await api("DELETE", `/workouts/${sessionId}`);
			return text(`Deleted workout session ${sessionId}.`);
		},
	);

	// ── Tool: delete_exercise ─────────────────────────────────────────────────

	mcp.tool(
		"delete_exercise",
		"Delete a specific exercise from an existing workout session (keeps other exercises). Use get_today_summary first to find the session ID.",
		{
			sessionId: z.number().int().positive().describe("The workout session ID"),
			exerciseName: z.string().describe("Name of the exercise to remove"),
		},
		async ({ sessionId, exerciseName }) => {
			await api(
				"DELETE",
				`/workouts/${sessionId}/exercises?name=${encodeURIComponent(exerciseName)}`,
			);
			return text(`Removed "${exerciseName}" from session ${sessionId}.`);
		},
	);

	// ── Tool: log_meal ────────────────────────────────────────────────────────

	mcp.tool(
		"log_meal",
		"Log a meal with calories and protein. Call this when the user mentions food, eating, meals, calories, or macros. Always set mealLabel to the meal the user named (\"for dinner I had…\" → \"Dinner\"). Breakfast, lunch and dinner are one slot per day: logging one fills (replaces) that day's existing slot instead of adding a second. Any other meal type adds a new meal. Set restaurant to where the food came from (\"from Chipotle\" → \"Chipotle\"); if the user doesn't say, leave it out and it is saved as \"Home cooked\".",
		{
			// Required in the schema Claude sees so it always fills it in, but a
			// missing value (older cached tool lists) is still accepted as "".
			mealLabel: z
				.preprocess((v) => v ?? "", z.string().max(50))
				.describe(
					'Required. The meal the user named: "for breakfast/lunch/dinner I had…" → "Breakfast" / "Lunch" / "Dinner" (these fill that day\'s slot); another meal type they named → that, e.g. "Snack", "Pre-workout". Use "" only if they named no meal type. Never put the meal type in mealName instead.',
				),
			mealName: z
				.string()
				.optional()
				.describe('What was eaten, e.g. "Oatmeal & eggs", "Protein shake"'),
			restaurant: z
				.string()
				.max(100)
				.optional()
				.describe(
					`Where the food came from, e.g. "Chipotle", "Starbucks". Omit when the user doesn't say; it defaults to "${DEFAULT_RESTAURANT}".`,
				),
			calories: z.number().int().min(0).describe("Total calories"),
			proteinGrams: z.number().int().min(0).describe("Protein in grams"),
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
			dayType: z
				.enum(["training", "rest"])
				.optional()
				.describe(
					'Whether this is a training or rest day. Only set it when the user says so; when omitted the day keeps its current type (a new day is "training" if it has a workout, else "rest").',
				),
		},
		withDedup(
			apiKey,
			"log_meal",
			async ({
				mealLabel,
				mealName,
				restaurant,
				calories,
				proteinGrams,
				date,
				dayType,
			}) => {
				const logDate = date ?? todayStr();

				// Step 1: Find the day log (with its meals). Only create / update it
				// when it's missing or the user named a day type, so logging a meal
				// doesn't change the day's type.
				const logs = await api("GET", "/nutrition");
				let dayLog = logs.find((l) => l.logDate === logDate);
				if (!dayLog || (dayType && dayType !== dayLog.dayType)) {
					dayLog = await api("POST", "/nutrition", {
						logDate,
						dayType: dayType ?? dayLog?.dayType ?? (await defaultDayType(logDate)),
					});
				}

				// Step 2: Fill the existing Breakfast / Lunch / Dinner slot, or add a meal
				const plan = planMealWrite(dayLog.meals, {
					mealLabel,
					mealName,
					calories,
					proteinGrams,
				});
				plan.body.restaurant = restaurantOrDefault(restaurant);
				const result =
					plan.method === "PUT"
						? await api(
								"PUT",
								`/nutrition/${dayLog.id}/meals/${plan.mealId}`,
								plan.body,
							)
						: await api("POST", `/nutrition/${dayLog.id}/meals`, plan.body);

				const totalCal = result.totalCalories ?? calories;
				const totalProt = result.totalProtein ?? proteinGrams;
				const what = [
					plan.body.mealLabel,
					plan.body.mealName && `"${plan.body.mealName}"`,
					`from ${plan.body.restaurant}`,
				]
					.filter(Boolean)
					.join(" ");
				const replaced = plan.replaced
					? ` (replaced ${plan.replaced.mealName ? `"${plan.replaced.mealName}"` : "the previous entry"}, ${plan.replaced.calories} kcal)`
					: "";

				return text(
					`${plan.replaced ? "Updated" : "Logged"} meal${what ? ` ${what}` : ""}: ${calories} kcal, ${proteinGrams}g protein on ${logDate}${replaced}\nDay totals: ${totalCal} kcal, ${totalProt}g protein`,
				);
			},
		),
	);

	// ── Tool: delete_meal ─────────────────────────────────────────────────────

	mcp.tool(
		"delete_meal",
		"Delete a single meal entry from a nutrition day log. Use this to fix a double-logged meal or remove a meal entered by mistake. Call get_today_summary first to find the log ID and meal ID.",
		{
			logId: z
				.number()
				.int()
				.positive()
				.describe(
					"The nutrition day log ID (get from get_today_summary — shown as 'log ID')",
				),
			mealId: z
				.number()
				.int()
				.positive()
				.describe(
					"The meal ID to delete (get from get_today_summary — shown as 'meal ID' next to each meal)",
				),
		},
		async ({ logId, mealId }) => {
			await api("DELETE", `/nutrition/${logId}/meals/${mealId}`);
			return text(`Deleted meal ${mealId} from nutrition log ${logId}.`);
		},
	);

	// ── Tool: edit_meal ───────────────────────────────────────────────────────

	mcp.tool(
		"edit_meal",
		"Update a previously logged meal's label, name, restaurant, calories, or protein. Use this to correct a meal that was logged with the wrong values. Only the fields you provide are changed; omitted fields keep their current values. Call get_today_summary first to find the log ID and meal ID.",
		{
			logId: z
				.number()
				.int()
				.positive()
				.describe(
					"The nutrition day log ID (get from get_today_summary — shown as 'log ID')",
				),
			mealId: z
				.number()
				.int()
				.positive()
				.describe(
					"The meal ID to edit (get from get_today_summary — shown as 'meal ID' next to each meal)",
				),
			mealLabel: z
				.string()
				.max(50)
				.optional()
				.describe(
					'New label ("Breakfast", "Lunch", "Dinner" or custom). Omit to keep the current label.',
				),
			mealName: z
				.string()
				.optional()
				.describe("New description of what was eaten. Omit to keep it."),
			restaurant: z
				.string()
				.max(100)
				.optional()
				.describe(
					`Where the food came from, e.g. "Chipotle" or "${DEFAULT_RESTAURANT}". Omit to keep the current restaurant.`,
				),
			calories: z
				.number()
				.int()
				.min(0)
				.optional()
				.describe("New calorie total. Omit to keep the current value."),
			proteinGrams: z
				.number()
				.int()
				.min(0)
				.optional()
				.describe("New protein in grams. Omit to keep the current value."),
		},
		withDedup(
			apiKey,
			"edit_meal",
			async ({
				logId,
				mealId,
				mealLabel,
				mealName,
				restaurant,
				calories,
				proteinGrams,
			}) => {
				if (
					mealLabel === undefined &&
					mealName === undefined &&
					restaurant === undefined &&
					calories === undefined &&
					proteinGrams === undefined
				) {
					return text(
						"Nothing to edit — provide at least one of mealLabel, mealName, restaurant, calories, or proteinGrams.",
					);
				}

				// The backend PUT replaces all fields, so fetch the current meal
				// and merge in only the fields the caller wants to change.
				const logs = await api("GET", "/nutrition");
				const dayLog = logs.find((l) => l.id === logId);
				const current = dayLog?.meals?.find((m) => m.id === mealId);
				if (!current) {
					return text(
						`No meal ${mealId} found in nutrition log ${logId}. Call get_today_summary to find the right IDs.`,
					);
				}

				const payload = {
					mealLabel: mealLabel !== undefined ? mealLabel : current.mealLabel,
					mealName: mealName !== undefined ? mealName : current.mealName,
					restaurant:
						restaurant !== undefined
							? restaurant.trim() || null
							: current.restaurant,
					calories: calories !== undefined ? calories : current.calories,
					proteinGrams:
						proteinGrams !== undefined ? proteinGrams : current.proteinGrams,
				};

				const result = await api(
					"PUT",
					`/nutrition/${logId}/meals/${mealId}`,
					payload,
				);

				const totalCal = result.totalCalories ?? payload.calories;
				const totalProt = result.totalProtein ?? payload.proteinGrams;

				return text(
					`Updated meal ${mealId}${payload.mealName ? ` "${payload.mealName}"` : ""}${payload.restaurant ? ` from ${payload.restaurant}` : ""}: ${payload.calories} kcal, ${payload.proteinGrams}g protein\nDay totals: ${totalCal} kcal, ${totalProt}g protein`,
				);
			},
		),
	);

	// ── Tool: log_steps ───────────────────────────────────────────────────────

	mcp.tool(
		"log_steps",
		"Log step count for a given date. Call this when the user mentions steps or walking. Creates or updates the step entry for the date.",
		{
			steps: z.number().int().min(0).describe("Number of steps"),
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
		},
		withDedup(apiKey, "log_steps", async ({ steps, date }) => {
			const logDate = date ?? todayStr();
			const result = await api("POST", "/steps", { logDate, steps });
			return text(
				`Logged ${steps.toLocaleString()} steps on ${result.logDate}`,
			);
		}),
	);

	// ── Tool: edit_steps ─────────────────────────────────────────────────────

	mcp.tool(
		"edit_steps",
		"Update the step count for a date. Use this when the user wants to correct or change a previously logged step count.",
		{
			steps: z.number().int().min(0).describe("New step count to set"),
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
		},
		withDedup(apiKey, "edit_steps", async ({ steps, date }) => {
			const logDate = date ?? todayStr();
			await api("POST", "/steps", { logDate, steps });
			return text(`Updated steps to ${steps.toLocaleString()} on ${logDate}`);
		}),
	);

	// ── Tool: delete_steps ────────────────────────────────────────────────────

	mcp.tool(
		"delete_steps",
		"Remove/clear the step count for a given date. Use this when the user wants to delete or clear their step count for a day.",
		{
			date: z
				.string()
				.optional()
				.describe("Date in YYYY-MM-DD format. Defaults to today."),
		},
		async ({ date }) => {
			const logDate = date ?? todayStr();
			const allLogs = await api("GET", "/steps");
			const existing = allLogs.find((s) => s.logDate === logDate);
			if (!existing) {
				return text(`No steps logged for ${logDate}. Nothing to delete.`);
			}
			await api("DELETE", `/steps/${existing.id}`);
			return text(`Cleared steps for ${logDate}`);
		},
	);

	// ── Tool: get_today_summary ───────────────────────────────────────────────

	mcp.tool(
		"get_today_summary",
		"Get a summary of everything logged today — weight, workouts, and nutrition. Call this when the user asks what they've logged or wants a recap.",
		{},
		async () => {
			const today = todayStr();
			const [weightData, workoutData, nutritionData, stepData] =
				await Promise.all([
					api("GET", "/weight"),
					api("GET", "/workouts"),
					api("GET", "/nutrition"),
					api("GET", "/steps"),
				]);

			const weight = weightData.find((w) => w.logDate === today);
			const workouts = workoutData.filter((w) => w.sessionDate === today);
			const nutrition = nutritionData.find((n) => n.logDate === today);
			const stepEntry = stepData.find((s) => s.logDate === today);

			const parts = [];

			parts.push(`📅 Summary for ${today}:\n`);

			if (weight) {
				parts.push(`⚖️ Weight: ${weight.weightLbs} lbs`);
			} else {
				parts.push("⚖️ Weight: not logged");
			}

			if (workouts.length > 0) {
				for (const workout of workouts) {
					parts.push(
						`\n🏋️ Workout${workout.sessionName ? ` (${workout.sessionName})` : ""} [session ID: ${workout.id}]:`,
					);
					if (workout.exerciseSets?.length > 0) {
						parts.push(...exerciseLines(workout.exerciseSets, "  "));
					} else {
						parts.push("  No exercises logged");
					}
				}
			} else {
				parts.push("\n🏋️ Workout: not logged");
			}

			if (stepEntry) {
				parts.push(`\n👟 Steps: ${stepEntry.steps.toLocaleString()}`);
			} else {
				parts.push("\n👟 Steps: not logged");
			}

			if (nutrition) {
				parts.push(
					`\n🍽️ Nutrition (${nutrition.dayType}) [log ID: ${nutrition.id}]:`,
				);
				parts.push(`  Calories: ${nutrition.totalCalories ?? 0} kcal`);
				parts.push(`  Protein: ${nutrition.totalProtein ?? 0}g`);
				if (nutrition.meals?.length > 0) {
					parts.push("  Meals:");
					for (const m of nutrition.meals) {
						parts.push(
							`    • ${describeMeal(m)} [meal ID: ${m.id}]: ${m.calories} kcal, ${m.proteinGrams}g protein`,
						);
					}
				}
			} else {
				parts.push("\n🍽️ Nutrition: not logged");
			}

			return text(parts.join("\n"));
		},
	);

	// ── Tool: get_personal_records ────────────────────────────────────────────

	mcp.tool(
		"get_personal_records",
		"Get all personal records (PRs) for each exercise. Call this when the user asks about their PRs or best lifts.",
		{},
		async () => {
			const prs = await api("GET", "/progress/prs");
			if (!prs.length) {
				return text("No personal records yet.");
			}
			const lines = prs.map(prLine);
			return text(`🏆 Personal Records:\n${lines.join("\n")}`);
		},
	);

	// ── Tool: get_all_workouts ────────────────────────────────────────────────

	mcp.tool(
		"get_all_workouts",
		"Get all workout sessions ever logged, including exercises, sets, reps, and weights. Call this when the user asks for their workout history, all sessions, or wants to review past training.",
		{
			date: z
				.string()
				.optional()
				.describe(
					"Filter to a specific date in YYYY-MM-DD format. Omit to get all sessions.",
				),
		},
		async ({ date }) => {
			const sessions = await api(
				"GET",
				date ? `/workouts?date=${encodeURIComponent(date)}` : "/workouts",
			);
			if (!sessions.length) {
				return text(
					date ? `No workout found for ${date}.` : "No workouts logged yet.",
				);
			}
			const lines = [];
			for (const session of sessions) {
				lines.push(
					`\n📅 ${session.sessionDate}${session.sessionName ? ` — "${session.sessionName}"` : ""} [ID: ${session.id}]`,
				);
				const exercises = exerciseLines(session.exerciseSets, "  ");
				if (exercises.length === 0) {
					lines.push("  No exercises logged");
				} else {
					lines.push(...exercises);
				}
			}
			return text(
				`🏋️ Workout History (${sessions.length} session${sessions.length === 1 ? "" : "s"}):${lines.join("\n")}`,
			);
		},
	);

	// ── Tool: get_all_weight ──────────────────────────────────────────────────

	mcp.tool(
		"get_all_weight",
		"Get the full weight log — every weight entry ever recorded. Call this when the user asks about their weight history, trends, or progress over time.",
		{},
		async () => {
			const entries = await api("GET", "/weight");
			if (!entries.length) {
				return text("No weight entries logged yet.");
			}
			const lines = entries
				.sort((a, b) => a.logDate.localeCompare(b.logDate))
				.map((e) => `  ${e.logDate}: ${e.weightLbs} lbs`);
			const weights = entries.map((e) => e.weightLbs);
			const min = Math.min(...weights);
			const max = Math.max(...weights);
			const avg =
				Math.round((weights.reduce((s, w) => s + w, 0) / weights.length) * 10) /
				10;
			return text(
				`⚖️ Weight History (${entries.length} entries):\n${lines.join("\n")}\n\nMin: ${min} lbs  |  Max: ${max} lbs  |  Avg: ${avg} lbs`,
			);
		},
	);

	// ── Tool: get_all_stats ───────────────────────────────────────────────────

	mcp.tool(
		"get_all_stats",
		'Get a full overview of all logged data — weight history, workout count, nutrition totals, steps, and strength progress. Call this when the user wants a complete summary or asks "how am I doing overall?".',
		{},
		async () => {
			const [weightData, workoutData, nutritionData, stepData, strengthData] =
				await Promise.all([
					api("GET", "/weight"),
					api("GET", "/workouts"),
					api("GET", "/nutrition"),
					api("GET", "/steps"),
					api("GET", "/progress/strength"),
				]);

			const parts = [];

			// Weight
			if (weightData.length) {
				const sorted = [...weightData].sort((a, b) =>
					a.logDate.localeCompare(b.logDate),
				);
				const first = sorted[0];
				const last = sorted[sorted.length - 1];
				const delta = Math.round((last.weightLbs - first.weightLbs) * 10) / 10;
				parts.push(
					`⚖️ Weight: ${weightData.length} entries | Current: ${last.weightLbs} lbs | Change: ${delta >= 0 ? "+" : ""}${delta} lbs (${first.logDate} → ${last.logDate})`,
				);
			} else {
				parts.push("⚖️ Weight: no entries");
			}

			// Workouts
			parts.push(
				`\n🏋️ Workouts: ${workoutData.length} session${workoutData.length === 1 ? "" : "s"} logged`,
			);
			if (workoutData.length) {
				const sorted = [...workoutData].sort((a, b) =>
					a.sessionDate.localeCompare(b.sessionDate),
				);
				parts.push(
					`   First: ${sorted[0].sessionDate}  |  Last: ${sorted[sorted.length - 1].sessionDate}`,
				);
			}

			// Strength PRs (lifts only; runs and holds are in get_personal_records)
			const liftProgress = strengthData.filter(
				(e) => (e.kind ?? "lift") === "lift",
			);
			if (liftProgress.length) {
				parts.push("\n🏆 Strength PRs:");
				for (const ex of liftProgress) {
					const maxWeight = Math.max(...ex.data.map((d) => d.maxWeightLbs));
					parts.push(`   • ${ex.exerciseName}: ${maxWeight} lbs`);
				}
			}

			// Nutrition
			if (nutritionData.length) {
				const totalCal = nutritionData.reduce(
					(s, n) => s + (n.totalCalories ?? 0),
					0,
				);
				const totalProt = nutritionData.reduce(
					(s, n) => s + (n.totalProtein ?? 0),
					0,
				);
				const avgCal = Math.round(totalCal / nutritionData.length);
				const avgProt = Math.round(totalProt / nutritionData.length);
				parts.push(
					`\n🍽️ Nutrition: ${nutritionData.length} days logged | Avg: ${avgCal} kcal / ${avgProt}g protein per day`,
				);
			} else {
				parts.push("\n🍽️ Nutrition: no entries");
			}

			// Steps
			if (stepData.length) {
				const totalSteps = stepData.reduce((s, e) => s + e.steps, 0);
				const avgSteps = Math.round(totalSteps / stepData.length);
				parts.push(
					`\n👟 Steps: ${stepData.length} days logged | Avg: ${avgSteps.toLocaleString()} steps/day | Total: ${totalSteps.toLocaleString()}`,
				);
			} else {
				parts.push("\n👟 Steps: no entries");
			}

			return text(`📊 All-time Stats:\n\n${parts.join("\n")}`);
		},
	);

	// ── Tool: get_strength_progress ───────────────────────────────────────────

	mcp.tool(
		"get_strength_progress",
		"Get detailed strength progress for all exercises — weight progression, reps, dates, and trends over time. More detailed than PRs alone, showing full history. Call this when the user asks about lift progression, strength trends, or how a specific exercise has improved over time.",
		{
			exerciseName: z
				.string()
				.optional()
				.describe(
					"Optional filter to a specific exercise name. Omit to get all exercises.",
				),
		},
		async ({ exerciseName }) => {
			const allProgress = await api("GET", "/progress/strength");

			// Lifts only: runs and holds are in get_personal_records and get_workouts_by_exercise.
			const lifts = allProgress.filter((p) => (p.kind ?? "lift") === "lift");
			const filtered = exerciseName
				? lifts.filter((p) =>
						p.exerciseName.toLowerCase().includes(exerciseName.toLowerCase()),
					)
				: lifts;

			if (!filtered.length) {
				return text(
					exerciseName
						? `No progress data found for "${exerciseName}".`
						: "No strength progress data yet.",
				);
			}

			const lines = [];
			for (const exercise of filtered) {
				lines.push(`\n💪 ${exercise.exerciseName}:`);
				if (exercise.data && exercise.data.length > 0) {
					// Show the most recent attempts first
					const recent = exercise.data.slice(0, 10); // Show last 10 sessions
					for (const session of recent) {
						const date = session.sessionDate;
						const weight = session.maxWeightLbs;
						const reps = session.repScheme;
						const sets = session.setCount;
						lines.push(
							`  • ${date}: ${weight} lbs — ${sets} set${sets === 1 ? "" : "s"} (${reps})`,
						);
					}
					if (exercise.data.length > 10) {
						lines.push(
							`  ... and ${exercise.data.length - 10} more session${exercise.data.length - 10 === 1 ? "" : "s"}`,
						);
					}
					// Show progression trend
					const first = exercise.data[exercise.data.length - 1];
					const last = exercise.data[0];
					const trend =
						Math.round((last.maxWeightLbs - first.maxWeightLbs) * 10) / 10;
					const trendSymbol = trend > 0 ? "📈" : trend < 0 ? "📉" : "➡️";
					lines.push(
						`  ${trendSymbol} Total change: ${trend > 0 ? "+" : ""}${trend} lbs (${first.maxWeightLbs} → ${last.maxWeightLbs})`,
					);
				} else {
					lines.push("  No data logged");
				}
			}

			return text(`💪 Strength Progress:${lines.join("\n")}`);
		},
	);

	// ── Tool: undo_last_action ────────────────────────────────────────────────

	mcp.tool(
		"undo_last_action",
		"Reverse the most recent destructive action (delete_workout, delete_exercise, delete_meal, delete_steps, delete_weight, delete nutrition log). Restores the data from the deletion journal. The restored entity gets a fresh ID. Call this when the user says 'undo', 'put that back', 'I didn't mean to delete that', etc.",
		{},
		async () => {
			try {
				const result = await api("POST", "/undo");
				return text(
					`↩️ Undid: ${result.summary}\n(Restored a ${result.entityType.replace(/_/g, " ")}.)`,
				);
			} catch (err) {
				const msg = String(err.message ?? err);
				if (msg.includes("404")) {
					return text(
						"Nothing to undo. The deletion journal is empty (or all entries are already restored / older than 30 days).",
					);
				}
				throw err;
			}
		},
	);

	// ── Tool: list_recent_actions ─────────────────────────────────────────────

	mcp.tool(
		"list_recent_actions",
		"List the most recent destructive actions (up to 20) that are still undoable. Each entry shows the entity type, a human summary, and when it happened. Call this when the user asks 'what can I undo?' or 'what did I delete recently?'.",
		{},
		async () => {
			const entries = await api("GET", "/undo/recent");
			if (!entries.length) {
				return text("No undoable actions in the last 30 days.");
			}
			const lines = entries.map((entry, index) => {
				const when = new Date(entry.createdAt).toISOString().replace("T", " ").slice(0, 19);
				return `  ${index + 1}. [${entry.entityType}] ${entry.summary}  (${when})`;
			});
			return text(
				`↩️ Undoable actions (most recent first):\n${lines.join("\n")}\n\nCall undo_last_action to reverse #1.`,
			);
		},
	);

	// ── Tool: get_workouts_by_exercise ───────────────────────────────────────

	mcp.tool(
		"get_workouts_by_exercise",
		"Find all workout sessions where a specific exercise was performed. Shows every date and session where that exercise appears. Call this when the user wants to see their history with a particular lift.",
		{
			exerciseName: z
				.string()
				.describe(
					'Name of the exercise to search for, e.g. "Bench Press", "Squat", "Deadlift"',
				),
		},
		async ({ exerciseName }) => {
			const sessions = await api(
				"GET",
				`/workouts/by-exercise/${encodeURIComponent(exerciseName)}`,
			);

			if (!sessions.length) {
				return text(`No workouts found for "${exerciseName}".`);
			}

			const lines = [];
			for (const session of sessions) {
				lines.push(
					`\n📅 ${session.sessionDate}${session.sessionName ? ` — "${session.sessionName}"` : ""} [ID: ${session.id}]`,
				);

				// Find this exercise in the session
				const exerciseSets = session.exerciseSets.filter(
					(s) => s.exerciseName.toLowerCase() === exerciseName.toLowerCase(),
				);
				if (exerciseSets.length > 0) {
					const grouped = exerciseSets.reduce((acc, s) => {
						if (!acc[s.setNumber]) acc[s.setNumber] = [];
						acc[s.setNumber].push(s);
						return acc;
					}, {});

					for (const setNum of Object.keys(grouped).sort(
						(a, b) => parseInt(a) - parseInt(b),
					)) {
						const set = grouped[setNum][0];
						lines.push(`  Set ${setNum}: ${describeSet(set)}`);
					}
				}
			}

			return text(
				`🔍 All sessions with "${exerciseName}" (${sessions.length} session${sessions.length === 1 ? "" : "s"}):${lines.join("\n")}`,
			);
		},
	);

	return mcp;
}

// ── Express + Streamable HTTP transport ─────────────────────────────────────

const app = express();
app.use(express.json());

// CORS — required for Claude.ai to connect from the browser
app.use((req, res, next) => {
	res.setHeader("Access-Control-Allow-Origin", "*");
	res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
	res.setHeader(
		"Access-Control-Allow-Headers",
		"Content-Type, Accept, mcp-session-id, x-api-key",
	);
	res.setHeader("Access-Control-Expose-Headers", "mcp-session-id");
	if (req.method === "OPTIONS") {
		res.status(204).end();
		return;
	}
	next();
});

// Session store: sessionId → { transport, server }
// Claude.ai opens an SSE stream via GET after the initial POST/initialize,
// so we need sessions to tie those two requests together.
const sessions = new Map();

function cleanupSession(sessionId) {
	const session = sessions.get(sessionId);
	if (session) {
		sessions.delete(sessionId);
		session.transport.close().catch(() => {});
		session.server.close().catch(() => {});
	}
}

app.post("/mcp", async (req, res) => {
	const apiKey = resolveApiKey(req);
	if (!apiKey) {
		res.status(401).json({
			jsonrpc: "2.0",
			error: {
				code: -32001,
				message:
					"API key required. Pass ?apiKey=<your-key> or X-API-Key header.",
			},
			id: null,
		});
		return;
	}

	// If the client already has a session, route to its transport.
	const existingId = req.headers["mcp-session-id"];
	if (existingId) {
		const session = sessions.get(existingId);
		if (!session) {
			res.status(404).json({
				jsonrpc: "2.0",
				error: {
					code: -32001,
					message:
						"Session not found. Start a new session by omitting mcp-session-id.",
				},
				id: null,
			});
			return;
		}
		try {
			await session.transport.handleRequest(req, res, req.body);
		} catch (error) {
			console.error("Error handling MCP POST (existing session):", error);
			if (!res.headersSent) res.status(500).end();
		}
		return;
	}

	// New session (initialize request).
	try {
		const mcpServer = createMcpServer(apiKey, req.query?.tz);
		const transport = new StreamableHTTPServerTransport({
			sessionIdGenerator: () => randomUUID(),
		});

		await mcpServer.connect(transport);
		await transport.handleRequest(req, res, req.body);

		const sessionId = transport.sessionId;
		if (sessionId) {
			sessions.set(sessionId, { transport, server: mcpServer });
			transport.onclose = () => cleanupSession(sessionId);
		} else {
			// No session ID assigned — close immediately after response.
			res.on("close", () => {
				transport.close().catch(() => {});
				mcpServer.close().catch(() => {});
			});
		}
	} catch (error) {
		console.error("Error handling MCP POST (new session):", error);
		if (!res.headersSent) {
			res.status(500).json({
				jsonrpc: "2.0",
				error: { code: -32603, message: "Internal server error" },
				id: null,
			});
		}
	}
});

// GET — SSE stream. Claude.ai opens this after initialize to receive
// server-initiated messages. Route to the existing session's transport.
app.get("/mcp", async (req, res) => {
	const sessionId = req.headers["mcp-session-id"];
	if (!sessionId || !sessions.has(sessionId)) {
		res.status(400).json({
			jsonrpc: "2.0",
			error: {
				code: -32001,
				message:
					"Missing or invalid mcp-session-id. Initialize via POST first.",
			},
			id: null,
		});
		return;
	}
	try {
		await sessions.get(sessionId).transport.handleRequest(req, res);
	} catch (error) {
		console.error("Error handling MCP GET (SSE):", error);
		if (!res.headersSent) res.status(500).end();
	}
});

// DELETE — session teardown.
app.delete("/mcp", async (req, res) => {
	const sessionId = req.headers["mcp-session-id"];
	if (sessionId && sessions.has(sessionId)) {
		try {
			await sessions.get(sessionId).transport.handleRequest(req, res);
		} catch (err) {
			console.warn('MCP DELETE session teardown failed:', err);
		}
		cleanupSession(sessionId);
	} else {
		res.status(404).json({
			jsonrpc: "2.0",
			error: { code: -32001, message: "Session not found." },
			id: null,
		});
	}
});

// Health check
app.get("/health", (req, res) => {
	res.json({ status: "ok", server: "progresslog-mcp" });
});

app.listen(PORT, "0.0.0.0", () => {
	console.log(`Progress Logger MCP server listening on port ${PORT}`);
	console.log(`API target: ${API_BASE}`);
});
