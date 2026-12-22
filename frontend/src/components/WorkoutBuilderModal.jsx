import { useState } from "react";
import { Pencil } from "lucide-react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import { tapSuccess } from "../native/haptics";
import { formatDayLabel } from "../utils/date";
import Modal from "./Modal";
import ExerciseListEditor from "./ExerciseListEditor";
import useWeightUnit from "../hooks/useWeightUnit";
import useWorkouts from "../hooks/useWorkouts";
import useWeightLog from "../hooks/useWeightLog";
import {
	bodyWeightOn,
	canonicalExerciseName,
	emptyExercise,
	exercisesToPayload,
	lastTimeSets,
} from "../utils/workout";
import {
	clearMatchCache,
	fetchMatches,
	keepName,
	suggestionFor,
} from "../utils/exerciseMatches";
import "./WorkoutBuilderModal.css";

const now = new Date();
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** Typed names that look like an existing lift: [{ from, to }]. */
async function closeNames(exercises) {
	const names = [
		...new Set(exercises.map((ex) => ex.exerciseName.trim()).filter(Boolean)),
	];
	const found = await Promise.all(
		names.map(async (name) => {
			const match = suggestionFor(name, await fetchMatches(name));
			return match ? { from: name, to: match.name } : null;
		}),
	);
	return found.filter(Boolean);
}

/** Your last `n` workout names, newest first, each once (any capitals). */
function recentNames(workouts, n = 4) {
	const seen = new Set();
	return (Array.isArray(workouts) ? workouts : [])
		.filter((w) => w.sessionName?.trim())
		.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
		.map((w) => w.sessionName.trim())
		.filter((name) => {
			const key = name.toLowerCase();
			return !seen.has(key) && seen.add(key);
		})
		.slice(0, n);
}

const liftKey = (name) => canonicalExerciseName(name).trim().toLowerCase();

/**
 * One new exercise at a time. With `existingSession` it's added to that
 * workout; a lift the workout already has goes to `onExistingExercise`
 * ({ name, sets }: its sets plus the new ones) so its own sheet opens instead.
 * Without one, it starts a workout, with an optional name.
 */
export default function WorkoutBuilderModal({
	prefillDate,
	existingSession,
	onExistingExercise,
	onClose,
	onSaved,
}) {
	const { unit } = useWeightUnit();
	const isAdding = Boolean(existingSession?.id);
	// The day the sheet was opened for; the sheet doesn't change it.
	const date = existingSession?.sessionDate ?? prefillDate ?? TODAY;
	const [sessionName, setSessionName] = useState(
		existingSession?.sessionName ?? "",
	);
	const [exercises, setExercises] = useState(() => [emptyExercise()]);
	const [err, setErr] = useState("");
	const [saving, setSaving] = useState(false);
	// Close names found on Save, waiting for "use existing" or "save as typed".
	const [similar, setSimilar] = useState(null);
	const { data: workouts } = useWorkouts();
	const recent = recentNames(workouts);
	const { data: weights, refetch: refetchWeights } = useWeightLog();
	const bodyWeight = bodyWeightOn(weights, date);
	const lastSetsFor = (name) =>
		lastTimeSets(workouts, name, date, existingSession?.id);
	const sessionsWith = (name) => {
		const key = liftKey(name);
		return (Array.isArray(workouts) ? workouts : []).filter((w) =>
			(w.exerciseSets ?? []).some((s) => liftKey(s.exerciseName) === key),
		).length;
	};

	async function submit(e) {
		e.preventDefault();
		if (saving) return;
		setErr("");
		setSaving(true);
		let found;
		try {
			found = await closeNames(exercises);
		} finally {
			setSaving(false);
		}
		if (found.length > 0) {
			setSimilar(found);
			return;
		}
		await save(exercises);
	}

	function applyExistingNames() {
		const renamed = exercises.map((ex) => {
			const swap = similar.find((s) => s.from === ex.exerciseName.trim());
			return swap ? { ...ex, exerciseName: swap.to } : ex;
		});
		setExercises(renamed);
		setSimilar(null);
		save(renamed);
	}

	function saveAsTyped() {
		for (const { from } of similar) keepName(from);
		setSimilar(null);
		save(exercises);
	}

	async function save(list) {
		const toSave = exercisesToPayload(list, unit, {
			lastSetsFor,
			bodyWeightLbs: bodyWeight?.weightLbs ?? null,
			workouts,
		});
		if (isAdding) {
			const [exercise] = toSave;
			if (!exercise) {
				setErr("Add a name and tick at least one set.");
				return;
			}
			const already = existingSession.exerciseSets
				.filter(
					(s) => liftKey(s.exerciseName) === liftKey(exercise.exerciseName),
				)
				.sort((a, b) => a.setNumber - b.setNumber);
			if (already.length > 0) {
				onExistingExercise({
					name: canonicalExerciseName(already[0].exerciseName),
					sets: [
						...already,
						...exercise.sets.map((set, i) => ({
							...set,
							setNumber: already.length + i + 1,
						})),
					],
				});
				return;
			}
		}
		setSaving(true);
		try {
			if (isAdding) {
				await api.post(`/workouts/${existingSession.id}/exercises`, toSave[0]);
			} else {
				await api.post("/workouts", {
					sessionDate: date,
					sessionName: sessionName.trim() || null,
					exercises: toSave,
				});
			}
			clearMatchCache();
			tapSuccess();
			onSaved();
			onClose();
		} catch (ex) {
			setErr(errorMessage(ex, "Failed to save."));
		} finally {
			setSaving(false);
		}
	}

	return (
		<Modal
			title={isAdding ? "New Exercise" : "Log Workout"}
			onClose={onClose}
			form={{
				id: "workout-form",
				saving,
				disabled: Boolean(similar),
				saveLabel: "Add",
			}}
		>
			<form id="workout-form" className="wbm-form" onSubmit={submit}>
				{err && <div className="modal-error">{err}</div>}

				{!isAdding && (
					<div className="wbm-title">
						{/* Tapping the title, pencil included, edits it. The hidden copy of
						    the text sizes the box, so the pencil sits right after the name. */}
						<div
							className="wbm-title-row"
							onClick={(e) => e.currentTarget.querySelector("input").focus()}
						>
							<span
								className="wbm-title-field"
								data-value={sessionName || "Name this workout"}
							>
								<input
									id="workout-session-name"
									className="wbm-title-input"
									type="text"
									aria-label="Session Name"
									placeholder="Name this workout"
									autoComplete="off"
									value={sessionName}
									onChange={(e) => setSessionName(e.target.value)}
								/>
							</span>
							<Pencil
								className="wbm-title-pencil"
								size={19}
								aria-hidden="true"
							/>
						</div>
						{sessionName.trim() ? (
							<p className="wbm-title-date">{formatDayLabel(date)}</p>
						) : (
							recent.length > 0 && (
								<div
									className="wbm-recent"
									role="group"
									aria-label="Recent workout names"
								>
									{recent.map((name) => (
										<button
											key={name}
											type="button"
											className="wbm-recent-chip"
											onClick={() => setSessionName(name)}
										>
											{name}
										</button>
									))}
								</div>
							)
						)}
					</div>
				)}

				<ExerciseListEditor
					exercises={exercises}
					onChange={setExercises}
					lastSetsFor={lastSetsFor}
					sessionsWith={sessionsWith}
					bodyWeight={bodyWeight}
					date={date}
					onWeightLogged={refetchWeights}
				/>

				{similar && (
					<dialog
						open
						className="wbm-similar"
						role="alertdialog"
						aria-label="Similar names"
						ref={(el) => el?.scrollIntoView?.({ block: "nearest" })}
					>
						<h3 className="wbm-similar-title">
							{similar.length === 1
								? "1 name looks like a lift you already have"
								: `${similar.length} names look like lifts you already have`}
						</h3>
						{similar.map(({ from, to }) => (
							<div key={from} className="wbm-similar-row">
								<span className="wbm-similar-old">{from}</span>
								<span aria-hidden="true">→</span>
								<span className="wbm-similar-new">{to}</span>
							</div>
						))}
						<div className="wbm-did-actions">
							<button
								type="button"
								className="btn btn-sm btn-primary"
								onClick={applyExistingNames}
							>
								Use existing names &amp; save
							</button>
							<button
								type="button"
								className="btn btn-sm"
								onClick={saveAsTyped}
							>
								Save as Typed
							</button>
						</div>
					</dialog>
				)}
			</form>
		</Modal>
	);
}
