import { CirclePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useDayActions } from "../hooks/useDayActions";
import useWeightUnit from "../hooks/useWeightUnit";
import WeightModal from "./WeightModal";
import StepsModal from "./StepsModal";
import MealCards from "./MealCards";
import WorkoutBuilderModal from "./WorkoutBuilderModal";
import TemplatesSheet from "./TemplatesSheet";
import EditExerciseModal from "./EditExerciseModal";
import SwipeRow from "./SwipeRow";
import StatusRow, { AddRow } from "./StatusRow";
import ExerciseRow from "./ExerciseRow";
import MoreMenu from "./MoreMenu";
import useDeleteWithUndo from "../hooks/useDeleteWithUndo";
import useLongPress from "../hooks/useLongPress";
import useWorkoutTemplates from "../hooks/useWorkoutTemplates";
import useAuthStore from "../store/authStore";
import api from "../api";
import {
	bodyWeightOn,
	exerciseSummary,
	groupByExercise,
	lastTimeSets,
	prGroups,
	setsForExercise,
} from "../utils/workout";
import { readDraft } from "../utils/workoutDraft";
import "./DayDetail.css";

// A row that couldn't load: shown instead of a guessed "not logged".
function NotLoaded({ title }) {
	return (
		<div className="day-row">
			<StatusRow status="empty" title={title} detail="Not loaded." />
		</div>
	);
}

/**
 * One day's weight, steps, workout and meals: tap a row to edit, swipe or
 * long-press to delete (with Undo). Used by Today and by History's day sheet.
 * `prs` (Today) adds PR badges; `loadErrors` (Today) marks what didn't load.
 * `openSheet` (Today) is "meal" or "steps" when a tapped widget asks for one.
 */
export default function DayDetail({
	date,
	weightEntry,
	nutritionEntry,
	nutritionData,
	workoutEntry,
	stepEntry,
	onRefetchW,
	onRefetchN,
	onRefetchWo,
	onRefetchS,
	workouts = [],
	weights = [],
	prs = null,
	loadErrors = {},
	openSheet = null,
	onSheetOpened,
}) {
	const { unit, toDisplay } = useWeightUnit();
	const [modal, setModal] = useState(null);
	const [editExercise, setEditExercise] = useState(null);
	const [workoutMenuOpen, setWorkoutMenuOpen] = useState(false);
	const deleteWithUndo = useDeleteWithUndo();
	// Loaded here so the workout sheet opens with them, offline too.
	const { templates, ready: templatesReady } = useWorkoutTemplates();
	// The template whose button opened the workout sheet, or null.
	const [startWith, setStartWith] = useState(null);
	const workoutLongPress = useLongPress(() => setWorkoutMenuOpen(true));

	// New exercises go into the day's first session (the merged entry's id).
	const firstSession = workoutEntry && {
		...workoutEntry,
		exerciseSets: (workoutEntry.exerciseSets ?? []).filter(
			(s) => (s._sessionId ?? workoutEntry.id) === workoutEntry.id,
		),
	};

	const {
		renamingSession,
		setRenamingSession,
		renameValue,
		setRenameValue,
		renameSaving,
		submitRename,
		getOrCreateNutritionLogId,
	} = useDayActions({
		date,
		nutritionEntry,
		workoutEntry,
		onRefetchN,
		onRefetchWo,
	});

	const exerciseGroups = workoutEntry?.exerciseSets?.length
		? groupByExercise(workoutEntry.exerciseSets)
		: [];
	const badged = prs ? prGroups(exerciseGroups, prs) : new Set();
	const meals = nutritionEntry?.meals ?? [];

	// Sets left in a closed workout sheet, not saved yet.
	const username = useAuthStore((s) => s.username);
	const isAdding = Boolean(workoutEntry);
	const draft = readDraft(username, { date, isAdding, unit });
	const draftName = draft?.exercises[0]?.exerciseName.trim();

	const stepsFailed = Boolean(loadErrors.steps);
	useEffect(() => {
		if (!openSheet) return;
		if (openSheet === "steps" && !stepsFailed) setModal("steps");
		onSheetOpened();
	}, [openSheet, onSheetOpened, stepsFailed]);

	function close() {
		setModal(null);
		setStartWith(null);
	}

	// The first workout turns a rest day into a training day.
	async function workoutSaved() {
		onRefetchWo();
		if (workoutEntry || nutritionEntry?.dayType !== "rest") return;
		await api
			.post("/nutrition", { logDate: date, dayType: "training" })
			.catch(() => {}); // The day type can still be switched by hand.
		onRefetchN();
	}

	function remove(request, message, refresh) {
		return () => deleteWithUndo({ remove: request, message, refresh });
	}

	return (
		<div className="day-detail">
			{/* WEIGHT + STEPS: one row each — tap to edit, swipe to delete */}
			<div className="section-box day-daily-rows">
				{loadErrors.weight ? (
					<NotLoaded title="Weight" />
				) : weightEntry ? (
					<SwipeRow
						label="Weight"
						openLabel="Edit weight"
						className="day-row"
						onOpen={() => setModal("weight")}
						onDelete={remove(
							() => api.delete(`/weight/${weightEntry.id}`),
							"Weight deleted",
							onRefetchW,
						)}
					>
						<StatusRow
							status="done"
							title="Weight"
							detail={toDisplay(weightEntry.weightLbs) + " " + unit}
						/>
					</SwipeRow>
				) : (
					<AddRow
						title="Weight"
						label="Add weight"
						className="day-row"
						onClick={() => setModal("weight")}
					/>
				)}

				{loadErrors.steps ? (
					<NotLoaded title="Steps" />
				) : stepEntry ? (
					<SwipeRow
						label="Steps"
						openLabel="Edit steps"
						className="day-row"
						onOpen={() => setModal("steps")}
						onDelete={remove(
							() => api.delete(`/steps/${stepEntry.id}`),
							"Steps deleted",
							onRefetchS,
						)}
					>
						<StatusRow
							status="done"
							title="Steps"
							detail={`${stepEntry.steps.toLocaleString()} steps`}
						/>
					</SwipeRow>
				) : (
					<AddRow
						title="Steps"
						label="Add steps"
						className="day-row"
						onClick={() => setModal("steps")}
					/>
				)}
			</div>

			{/* WORKOUT */}
			<div className="section-box">
				<div className="section-header" {...(workoutEntry && workoutLongPress)}>
					<span className="section-title">
						Workout
						{workoutEntry?.sessionName && (
							<span className="workout-session-name">
								{workoutEntry.sessionName}
							</span>
						)}
					</span>
					<div className="btn-actions">
						{renamingSession ? (
							<>
								<input
									className="modal-input rename-session-input"
									type="text"
									placeholder="Session name"
									aria-label="Session name"
									value={renameValue}
									disabled={renameSaving}
									onChange={(e) => setRenameValue(e.target.value)}
									// Tapping out saves, like the sheets.
									onBlur={submitRename}
									onKeyDown={(e) => {
										if (e.key === "Enter") submitRename();
										if (e.key === "Escape") setRenamingSession(false);
									}}
									autoFocus
								/>
								<button
									className="btn btn-sm btn-primary"
									onClick={submitRename}
									disabled={renameSaving}
								>
									{renameSaving ? "Saving…" : "Save"}
								</button>
								<button
									className="btn btn-sm"
									// Keeps focus in the field, so cancelling doesn't save it on blur.
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => setRenamingSession(false)}
									disabled={renameSaving}
								>
									&times;
								</button>
							</>
						) : workoutEntry ? (
							<>
								{exerciseGroups.length > 0 && (
									<span className="section-header-meta">
										{exerciseSummary(workoutEntry.exerciseSets)}
									</span>
								)}
								<MoreMenu
									label="More actions for workout"
									open={workoutMenuOpen}
									onOpenChange={setWorkoutMenuOpen}
									items={[
										{
											label: "Rename",
											onSelect: () => {
												setRenameValue(workoutEntry.sessionName ?? "");
												setRenamingSession(true);
											},
										},
										{
											label: "Templates",
											hidden: !templatesReady,
											onSelect: () => setModal("templates"),
										},
										{
											label: "Delete Workout",
											destructive: true,
											onSelect: remove(
												() => api.delete(`/workouts/${workoutEntry.id}`),
												"Workout deleted",
												onRefetchWo,
											),
										},
									]}
								/>
							</>
						) : null}
					</div>
				</div>
				{loadErrors.workouts ? (
					<div className="section-body">
						<span className="muted">Not loaded.</span>
					</div>
				) : !workoutEntry ? (
					<div>
						<AddRow
							title={draft ? "Unsaved Workout" : "No workout yet"}
							label={draft ? "Continue workout" : "Start workout"}
							action={draft ? "Continue" : "Start"}
							className="day-row"
							onClick={() => setModal("workout")}
						/>
						{templatesReady && (
							<div className="day-templates-head">
								Templates
								<button
									type="button"
									className="day-templates-edit"
									aria-label="Edit Templates"
									onClick={() => setModal("templates")}
								>
									Edit
								</button>
							</div>
						)}
						{!draft && templates.length > 0 && (
							<div className="day-templates" data-no-page-swipe>
								{templates.map((template) => (
									<button
										key={template.name}
										type="button"
										className="day-template"
										aria-label={`Start ${template.name}`}
										onClick={() => {
											setStartWith(template);
											setModal("workout");
										}}
									>
										{template.name}
									</button>
								))}
							</div>
						)}
					</div>
				) : (
					<div className="status-rows">
						{exerciseGroups.length === 0 && (
							<div className="status-row-static">
								<StatusRow status="empty" title="No exercises yet" />
							</div>
						)}
						{exerciseGroups.map((g) => {
							const sessionId = g.sets[0]._sessionId ?? workoutEntry.id;
							return (
								<SwipeRow
									key={`${g.name}-${g.weight}-${g.addedWeightLbs}`}
									label={g.name}
									openLabel={`Edit ${g.name}`}
									className="exercise-row"
									onOpen={() =>
										setEditExercise({
											sessionId,
											name: g.name,
											sets: setsForExercise(
												workoutEntry.exerciseSets,
												g.name,
												sessionId,
											),
										})
									}
									onDelete={remove(
										() =>
											api.delete(`/workouts/${sessionId}/exercises`, {
												params: { name: g.name },
											}),
										`${g.name} deleted`,
										onRefetchWo,
									)}
								>
									<ExerciseRow
										name={g.name}
										weight={g.weight}
										sets={g.sets}
										bodyweight={g.bodyweight}
										addedWeightLbs={g.addedWeightLbs}
										kind={g.kind}
										isPR={badged.has(g)}
									/>
								</SwipeRow>
							);
						})}
						<div className="status-rows-footer">
							<button
								type="button"
								className="status-add-chip"
								onClick={() => setModal("workout")}
							>
								<CirclePlus size={20} aria-hidden="true" />
								{draft ? `Continue ${draftName || "Exercise"}` : "Add Exercise"}
							</button>
						</div>
					</div>
				)}
			</div>

			{/* NUTRITION */}
			<div className="section-box">
				<div className="section-header">
					<span className="section-title">Nutrition</span>
					<div className="btn-actions">
						{meals.length > 0 && (
							<span className="section-header-meta">
								{(nutritionEntry.totalCalories ?? 0).toLocaleString()} kcal ·{" "}
								{nutritionEntry.totalProtein ?? 0} g
							</span>
						)}
					</div>
				</div>
				{loadErrors.nutrition ? (
					<div className="section-body">
						<span className="muted">Not loaded.</span>
					</div>
				) : (
					<MealCards
						nutritionEntry={nutritionEntry ?? null}
						nutritionData={nutritionData}
						getOrCreateNutritionLogId={getOrCreateNutritionLogId}
						onSaved={onRefetchN}
						openAdd={openSheet === "meal"}
					/>
				)}
			</div>

			{/* Modals */}
			{modal === "weight" && (
				<WeightModal
					prefillDate={date}
					existing={weightEntry ?? null}
					weights={weights}
					onClose={close}
					onSaved={onRefetchW}
				/>
			)}
			{modal === "steps" && (
				<StepsModal
					key={date} // a sheet left open past midnight starts over
					prefillDate={date}
					existing={stepEntry ?? null}
					onClose={close}
					onSaved={onRefetchS}
				/>
			)}
			{modal === "workout" && (
				<WorkoutBuilderModal
					prefillDate={date}
					existingSession={firstSession}
					startWith={startWith}
					onExistingExercise={({ name, sets }) => {
						close();
						setEditExercise({
							sessionId: firstSession.id,
							name,
							sets,
							unsaved: true,
						});
					}}
					onClose={close}
					onSaved={workoutSaved}
				/>
			)}
			{modal === "templates" && <TemplatesSheet onClose={close} />}
			{editExercise && (
				<EditExerciseModal
					sessionId={editExercise.sessionId}
					exerciseName={editExercise.name}
					exerciseSets={editExercise.sets}
					sessionDate={date}
					lastSets={lastTimeSets(
						workouts,
						editExercise.name,
						date,
						editExercise.sessionId,
					)}
					bodyWeight={bodyWeightOn(weights, date)}
					workouts={workouts}
					unsaved={editExercise.unsaved}
					onWeightLogged={onRefetchW}
					onClose={() => setEditExercise(null)}
					onSaved={onRefetchWo}
				/>
			)}
		</div>
	);
}
