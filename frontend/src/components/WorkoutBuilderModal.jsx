import { useEffect, useRef, useState } from "react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import { tapSuccess } from "../native/haptics";
import { formatDayLabel } from "../utils/date";
import Modal from "./Modal";
import ExerciseListEditor from "./ExerciseListEditor";
import SheetTitleField from "./SheetTitleField";
import TemplatesSheet from "./TemplatesSheet";
import TypoCheck from "./TypoCheck";
import useWeightUnit from "../hooks/useWeightUnit";
import useUndoBar from "../hooks/useUndoBar";
import useWorkouts from "../hooks/useWorkouts";
import useWorkoutTemplates from "../hooks/useWorkoutTemplates";
import useWeightLog from "../hooks/useWeightLog";
import useAuthStore from "../store/authStore";
import { readDraft, removeDraft, writeDraft } from "../utils/workoutDraft";
import { savedName } from "../utils/pendingChanges";
import { findLiftTypo, replaceWeight } from "../utils/typo";
import { templateNamed } from "../utils/workoutTemplates";
import {
	bodyWeightOn,
	canonicalExerciseName,
	emptyExercise,
	exerciseNames,
	exercisesToPayload,
	lastTimeSets,
	lastWorkoutExercises,
	setRows,
	typed,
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

/**
 * Your last `n` workout names, newest first, each once (any capitals), apart
 * from ones there's a template for.
 */
function recentNames(workouts, templates, n = 4) {
	const seen = new Set(templates.map((t) => t.name.toLowerCase()));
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

/** Every exercise you've logged, the latest day's first. */
function recentExercises(workouts) {
	return exerciseNames(
		(Array.isArray(workouts) ? [...workouts] : [])
			.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
			.flatMap((w) => w.exerciseSets ?? []),
	);
}

const liftKey = (name) => canonicalExerciseName(name).trim().toLowerCase();

/**
 * Logs a workout: one new exercise, or, after tapping a template, its
 * exercises (a recent name without one: those from the last time you did it).
 * Only ticked sets are saved. Closing keeps what's entered on the phone for
 * next time (utils/workoutDraft), until it's saved or discarded. With
 * `existingSession` it's added to that workout; a lift the workout already has
 * goes to `onExistingExercise` ({ name, sets }: its sets plus the new ones) so
 * its own sheet opens instead. Without one, it starts a workout, with an
 * optional name.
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
	// Sets from the last time this sheet was closed without saving.
	const username = useAuthStore((s) => s.username);
	const [draft] = useState(() => readDraft(username, { date, isAdding, unit }));
	const [sessionName, setSessionName] = useState(
		existingSession?.sessionName ?? draft?.sessionName ?? "",
	);
	const [exercises, setExercises] = useState(
		() => draft?.exercises ?? [emptyExercise()],
	);
	const [discarding, setDiscarding] = useState(false);
	const discardLabel = `Discard ${isAdding ? "Exercise" : "Workout"}`;
	// A weight that looks like a typo, found on Save; and those confirmed.
	const [typo, setTypo] = useState(null);
	const [kept, setKept] = useState([]);
	const [err, setErr] = useState("");
	const [saving, setSaving] = useState(false);
	// Close names found on Save, waiting for "use existing" or "save as typed".
	const [similar, setSimilar] = useState(null);
	const { data: workouts } = useWorkouts();
	const {
		templates,
		ready: templatesReady,
		save: saveTemplates,
	} = useWorkoutTemplates();
	const recent = recentNames(workouts, templates);
	// The templates sheet in place of this one: "list", "new" or null.
	const [managing, setManaging] = useState(null);
	const [savingTemplate, setSavingTemplate] = useState(false);
	const [justSaved, setJustSaved] = useState(null); // a template's name
	const [undoBar, offerUndo] = useUndoBar();
	// Counts exercises deleted and brought back: the list is keyed by position,
	// so it starts afresh when positions shift.
	const [shifts, setShifts] = useState(0);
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

	// Sets worth keeping: ticked, or with numbers typed in.
	const isStarted = (ex) =>
		setRows(ex, lastSetsFor(ex.exerciseName), unit).some(
			(row) =>
				!row.removed &&
				(row.ticked || Object.keys(row.value).some((f) => typed(row.set[f]))),
		);
	const hasSets = exercises.some(isStarted);
	const forgetDraft = () => removeDraft(username, { date, isAdding });
	const hasDraft = useRef(Boolean(draft));
	useEffect(() => {
		if (hasSets)
			writeDraft(username, { date, isAdding, unit, sessionName, exercises });
		else if (hasDraft.current) removeDraft(username, { date, isAdding });
		hasDraft.current = hasSets;
	}, [hasSets, username, date, isAdding, unit, sessionName, exercises]);

	function discard() {
		forgetDraft();
		onClose();
	}

	/** What a workout called that has: its template's exercises, else last time's. */
	const exercisesOf = (name) =>
		templateNamed(templates, name)?.exercises ??
		lastWorkoutExercises(workouts, name, date, existingSession?.id);

	/** Names the workout, and adds its exercises. */
	function repeat(name) {
		setSessionName(name);
		const last = exercisesOf(name);
		if (last.length === 0) return;
		setExercises((prev) => {
			// Ones from another name tapped first go, unless they have sets.
			const named = prev.filter(
				(ex) => ex.exerciseName.trim() && (!ex.repeated || isStarted(ex)),
			);
			const have = new Set(named.map((ex) => liftKey(ex.exerciseName)));
			return [
				...named,
				...last
					.filter((n) => !have.has(liftKey(n)))
					.map((exerciseName) => ({
						...emptyExercise(),
						exerciseName,
						repeated: true,
					})),
			];
		});
	}

	function deleteExercise(index) {
		const removed = exercises[index];
		const rest = exercises.filter((_, i) => i !== index);
		setTypo(null);
		setShifts((n) => n + 1);
		setExercises(rest.length > 0 ? rest : [emptyExercise()]);
		offerUndo(`${removed.exerciseName.trim() || "Exercise"} deleted`, () => {
			setShifts((n) => n + 1);
			setExercises((prev) => {
				const [only] = prev;
				const blank =
					prev.length === 1 && !only.exerciseName.trim() && !isStarted(only);
				const list = blank ? [] : prev;
				return [...list.slice(0, index), removed, ...list.slice(index)];
			});
		});
	}

	const template = templateNamed(templates, sessionName);
	const newTemplate = {
		name: sessionName.trim(),
		exercises: [
			...new Set(
				exercises
					.map((ex) => ex.exerciseName.trim())
					.filter(Boolean)
					.map((n) => savedName(n, Array.isArray(workouts) ? workouts : [])),
			),
		],
	};
	const canSaveTemplate =
		!isAdding &&
		templatesReady &&
		!template &&
		newTemplate.name !== "" &&
		newTemplate.exercises.length > 0;

	async function saveAsTemplate() {
		setErr("");
		setSavingTemplate(true);
		try {
			await saveTemplates((list) => [...list, newTemplate]);
			tapSuccess();
			setJustSaved(newTemplate.name);
		} catch (ex) {
			setErr(errorMessage(ex, "Failed to save."));
		} finally {
			setSavingTemplate(false);
		}
	}

	// What an empty name field suggests: what's left of the workout's template or
	// last time, then your other recent exercises.
	const taken = new Set(
		[
			...exercises.map((ex) => ex.exerciseName),
			...(existingSession?.exerciseSets ?? []).map((s) => s.exerciseName),
		].map(liftKey),
	);
	const left = exercisesOf(sessionName).filter((n) => !taken.has(liftKey(n)));
	const before = [
		[
			template
				? `Left From ${template.name}`
				: `Left From Last ${sessionName.trim()}`,
			left,
		],
		[
			"Recent",
			recentExercises(workouts)
				.filter((n) => !taken.has(liftKey(n)) && !left.includes(n))
				.slice(0, 8),
		],
	];

	async function submit(e) {
		e.preventDefault();
		if (saving) return;
		setErr("");
		const odd = findLiftTypo(exercises, { lastSetsFor, workouts, unit, kept });
		setTypo(odd);
		if (odd) return;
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
				forgetDraft();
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
		if (toSave.length === 0 && list.some((ex) => ex.repeated)) {
			setErr("Tick at least one set.");
			return;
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
			forgetDraft();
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

	const chip = (name) => (
		<button
			key={name}
			type="button"
			className="wbm-recent-chip"
			onClick={() => repeat(name)}
		>
			{name}
		</button>
	);

	if (managing)
		return (
			<TemplatesSheet
				templates={templates}
				workouts={Array.isArray(workouts) ? workouts : []}
				suggestions={[
					...new Set([
						...recentExercises(workouts),
						...templates.flatMap((t) => t.exercises),
					]),
				]}
				startNew={managing === "new"}
				onSave={saveTemplates}
				onClose={() => setManaging(null)}
			/>
		);

	return (
		<Modal
			title={isAdding ? "New Exercise" : "Log Workout"}
			onClose={onClose}
			form={{
				id: "workout-form",
				closeLabel: hasSets ? "Close" : "Cancel",
				saving,
				disabled: Boolean(similar),
				saveLabel: "Add",
			}}
		>
			<form id="workout-form" className="wbm-form" onSubmit={submit}>
				{err && (
					<div
						className="modal-error"
						ref={(el) => el?.scrollIntoView?.({ block: "nearest" })}
					>
						{err}
					</div>
				)}

				{!isAdding && (
					<div className="wbm-title">
						<SheetTitleField
							id="workout-session-name"
							label="Session Name"
							placeholder="Name this workout"
							value={sessionName}
							onChange={(e) => setSessionName(e.target.value)}
						/>
						{sessionName.trim() ? (
							<p className="wbm-title-date">{formatDayLabel(date)}</p>
						) : (
							<>
								{templatesReady && (
									<div className="wbm-templates-head">
										<span id="wbm-templates">Templates</span>
										<button
											type="button"
											className="wbm-templates-edit"
											onClick={() => setManaging("list")}
										>
											Edit
										</button>
									</div>
								)}
								<div className="wbm-recent">
									{templates.length > 0 && (
										<div role="group" aria-labelledby="wbm-templates">
											{templates.map(({ name }) => chip(name))}
										</div>
									)}
									{recent.length > 0 && (
										<div role="group" aria-label="Recent workout names">
											{recent.map(chip)}
										</div>
									)}
									{templatesReady && (
										<button
											type="button"
											className="wbm-recent-chip wbm-recent-chip--new"
											onClick={() => setManaging("new")}
										>
											+ New
										</button>
									)}
								</div>
							</>
						)}
					</div>
				)}

				<ExerciseListEditor
					key={shifts}
					exercises={exercises}
					onDelete={isAdding ? undefined : deleteExercise}
					onChange={(update) => {
						setTypo(null);
						setExercises(update);
					}}
					before={before}
					lastSetsFor={lastSetsFor}
					sessionsWith={sessionsWith}
					bodyWeight={bodyWeight}
					date={date}
					onWeightLogged={refetchWeights}
				/>

				{exercises.length > 1 && (
					<button
						type="button"
						className="btn btn-sm wbm-add-exercise"
						onClick={() => setExercises((prev) => [...prev, emptyExercise()])}
					>
						+ Exercise
					</button>
				)}

				{canSaveTemplate ? (
					<div className="sheet-group">
						<button
							type="button"
							className="sheet-row-button"
							disabled={savingTemplate}
							onClick={saveAsTemplate}
						>
							Save as Template
						</button>
					</div>
				) : (
					template &&
					template.name === justSaved && (
						<div className="sheet-group">
							<p className="sheet-row-note" role="status">
								{justSaved} template saved
							</p>
						</div>
					)
				)}

				{typo && (
					<TypoCheck
						typo={typo}
						unit={unit}
						usualLabel="Your best is"
						onUse={(fix) => {
							setTypo(null);
							setExercises((prev) =>
								prev.map((ex, i) =>
									i === typo.index ? replaceWeight(ex, typo.value, fix) : ex,
								),
							);
						}}
						onKeep={(value) => {
							setTypo(null);
							setKept((prev) => [...prev, value]);
						}}
					/>
				)}

				{discarding && (
					<dialog
						open
						className="wbm-similar wbm-discard"
						role="alertdialog"
						aria-label={`${discardLabel}?`}
					>
						<h3 className="wbm-similar-title">{discardLabel}?</h3>
						<span>The sets you entered won&apos;t be saved.</span>
						<div className="wbm-did-actions">
							<button
								type="button"
								className="btn btn-sm btn-primary"
								autoFocus
								onClick={() => setDiscarding(false)}
							>
								Keep Editing
							</button>
							<button
								type="button"
								className="btn btn-sm btn-danger"
								onClick={discard}
							>
								Discard
							</button>
						</div>
					</dialog>
				)}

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

				{undoBar}

				{/* Its space is always there, so typing the first number moves nothing. */}
				{!discarding && (
					<div
						className="sheet-group sheet-group--spaced"
						style={hasSets ? undefined : { visibility: "hidden" }}
					>
						<button
							type="button"
							className="sheet-row-button sheet-row-button--danger"
							onClick={() => setDiscarding(true)}
						>
							{discardLabel}
						</button>
					</div>
				)}
			</form>
		</Modal>
	);
}
