import { useEffect, useState } from "react";
import { CirclePlus, CornerUpRight, Dumbbell, Moon } from "lucide-react";
import { tapSelection } from "../native/haptics";
import { PageHeader } from "../components/ios/Ios";
import api from "../api";
import useWeightLog from "../hooks/useWeightLog";
import useNutrition from "../hooks/useNutrition";
import useWorkouts from "../hooks/useWorkouts";
import useSteps from "../hooks/useSteps";
import useUserProfile from "../hooks/useUserProfile";
import usePRs from "../hooks/usePRs";
import { useDayActions } from "../hooks/useDayActions";
import WeightModal from "../components/WeightModal";
import StepsModal from "../components/StepsModal";
import DayInfoModal from "../components/DayInfoModal";
import MealCards from "../components/MealCards";
import WorkoutBuilderModal from "../components/WorkoutBuilderModal";
import EditExerciseModal from "../components/EditExerciseModal";
import DailyProgressBar from "../components/DailyProgressBar";
import SwipeRow from "../components/SwipeRow";
import StatusRow, { AddRow } from "../components/StatusRow";
import ExerciseRow from "../components/ExerciseRow";
import MoreMenu from "../components/MoreMenu";
import useDeleteWithUndo from "../hooks/useDeleteWithUndo";
import useLongPress from "../hooks/useLongPress";
import {
	bodyWeightOn,
	exerciseSummary,
	groupByExercise,
	lastTimeSets,
	setsForExercise,
} from "../utils/workout";
import { mergeWorkoutSessions } from "../utils/stats";
import useWeightUnit from "../hooks/useWeightUnit";
import useToday from "../hooks/useToday";
import useSwipe from "../hooks/useSwipe";
import { todayTotals } from "../utils/widget";
import { addDays, formatDayLabel } from "../utils/date";
import "../pages/WeeklyStats.css";
import "./Today.css";

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Today() {
	const TODAY = useToday();
	// Swipe right for earlier days; 0 is today, never later.
	const [daysBack, setDaysBack] = useState(0);
	const date = daysBack === 0 ? TODAY : addDays(TODAY, -daysBack);
	const swipe = useSwipe({
		onRight: () => setDaysBack((d) => d + 1),
		onLeft: () => setDaysBack((d) => Math.max(0, d - 1)),
		canLeft: daysBack > 0,
	});
	// Tapping the Today tab while on this page jumps back to today.
	useEffect(() => {
		const backToToday = (e) => e.detail === "/today" && setDaysBack(0);
		window.addEventListener("tab-reselect", backToToday);
		return () => window.removeEventListener("tab-reselect", backToToday);
	}, []);
	const {
		data: weightData,
		refetch: refetchWeight,
		loading: loadingWeight,
		error: errorWeight,
	} = useWeightLog();
	const {
		data: nutritionData,
		refetch: refetchNutrition,
		loading: loadingNutrition,
		error: errorNutrition,
	} = useNutrition();
	const {
		data: workoutData,
		refetch: refetchWorkouts,
		loading: loadingWorkouts,
		error: errorWorkouts,
	} = useWorkouts();
	const {
		data: stepData,
		refetch: refetchSteps,
		loading: loadingSteps,
		error: errorSteps,
	} = useSteps();
	const { goals, loading: loadingProfile } = useUserProfile();
	const {
		data: prsData,
		refetch: refetchPRs,
		loading: loadingPRs,
		error: errorPRs,
	} = usePRs();
	const { unit, toDisplay } = useWeightUnit();

	// PRs only drive the PR badges, so the page doesn't wait for them.
	const isLoading =
		loadingWeight ||
		loadingNutrition ||
		loadingWorkouts ||
		loadingSteps ||
		loadingProfile;
	const failedLoads = [
		[errorWeight, refetchWeight],
		[errorNutrition, refetchNutrition],
		[errorWorkouts, refetchWorkouts],
		[errorSteps, refetchSteps],
		[errorPRs, refetchPRs],
	].filter(([error]) => error);

	function retryFailedLoads() {
		failedLoads.forEach(([, refetch]) => refetch());
	}

	const [modal, setModal] = useState(null);
	const [editingEntry, setEditingEntry] = useState(null);
	const [editExercise, setEditExercise] = useState(null);
	const [appendBlankExercise, setAppendBlankExercise] = useState(false);
	const [workoutMenuOpen, setWorkoutMenuOpen] = useState(false);
	const [nutritionMenuOpen, setNutritionMenuOpen] = useState(false);
	const deleteWithUndo = useDeleteWithUndo();
	const workoutLongPress = useLongPress(() => setWorkoutMenuOpen(true));
	const nutritionLongPress = useLongPress(() => setNutritionMenuOpen(true));

	const todayWeightEntry = weightData.find((w) => w.logDate === date);
	const todayWorkoutSessions = workoutData.filter(
		(w) => w.sessionDate === date,
	);
	const todayWorkoutEntry = mergeWorkoutSessions(todayWorkoutSessions);
	const editableWorkoutSession = todayWorkoutSessions[0] ?? null;
	const hasSingleWorkoutSession = todayWorkoutSessions.length === 1;
	const todayNutritionEntry = nutritionData.find((n) => n.logDate === date);
	const todayStepEntry = stepData.find((s) => s.logDate === date);
	const totals = todayTotals({
		today: date,
		nutritionEntry: todayNutritionEntry,
		stepEntry: todayStepEntry,
		goals,
	});

	const [dayTypeSaving, setDayTypeSaving] = useState(false);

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
		nutritionEntry: todayNutritionEntry,
		workoutEntry: todayWorkoutEntry,
		onRefetchN: refetchNutrition,
		onRefetchWo: refetchWorkouts,
	});

	const exerciseGroups = todayWorkoutEntry?.exerciseSets?.length
		? groupByExercise(todayWorkoutEntry.exerciseSets)
		: [];

	// PR comparison: lexicographic (weight, setCount, maxRepsInSet). Higher is better.
	// Returns >0 if a beats b, <0 if a loses to b, 0 if tied.
	function comparePRTuple(a, b) {
		if (a.weight !== b.weight) return a.weight - b.weight;
		if (a.setCount !== b.setCount) return a.setCount - b.setCount;
		return a.maxRepsInSet - b.maxRepsInSet;
	}

	// A bodyweight exercise's PR is its most reps in one set, so reps lead its tuple.
	function tupleForGroup(g) {
		const maxRepsInSet = g.sets.reduce((m, s) => Math.max(m, s.reps ?? 0), 0);
		return {
			weight: g.bodyweight ? maxRepsInSet : g.weight,
			setCount: g.sets.length,
			maxRepsInSet,
		};
	}

	const prMap = Object.fromEntries(
		(prsData ?? []).map((pr) => [
			pr.exerciseName,
			{
				weight: pr.bodyweight
					? (pr.maxRepsInSet ?? 0)
					: parseFloat(pr.maxWeightLbs),
				setCount: pr.setCount ?? 0,
				maxRepsInSet: pr.maxRepsInSet ?? 0,
			},
		]),
	);

	// Find today's best tuple per exercise (across its weight-groups).
	const todayBestByExercise = {};
	for (const g of exerciseGroups) {
		const tuple = tupleForGroup(g);
		const current = todayBestByExercise[g.name];
		if (current == null || comparePRTuple(tuple, current) > 0) {
			todayBestByExercise[g.name] = tuple;
		}
	}

	function refreshWorkouts() {
		refetchWorkouts();
		refetchPRs();
	}

	function closeModal() {
		setModal(null);
		setEditingEntry(null);
		setAppendBlankExercise(false);
	}

	function openWorkoutModal({ appendBlank = false } = {}) {
		setAppendBlankExercise(appendBlank);
		setModal("workout");
	}

	async function toggleDayType() {
		if (dayTypeSaving) return;
		tapSelection();
		setDayTypeSaving(true);
		const current = todayNutritionEntry?.dayType ?? "training";
		const next = current === "training" ? "rest" : "training";
		try {
			await api.post("/nutrition", {
				logDate: date,
				dayType: next,
			});
			refetchNutrition();
		} catch (err) {
			console.warn("toggleDayType failed:", err);
		} finally {
			setDayTypeSaving(false);
		}
	}

	const dayType = todayNutritionEntry?.dayType ?? "training";

	if (isLoading) {
		return (
			<div className="page today-page">
				<PageHeader
					title={formatDayLabel(TODAY)}
					titleClassName="today-title"
				/>
				<div className="loading-state">Loading your daily stats…</div>
			</div>
		);
	}

	return (
		<div
			className={"page today-page" + (daysBack > 0 ? " is-earlier-day" : "")}
		>
			{failedLoads.length > 0 && (
				<div className="notice error today-load-error">
					<span>Couldn't load some of today's data.</span>
					<button className="btn btn-sm" onClick={retryFailedLoads}>
						Retry
					</button>
				</div>
			)}
			<PageHeader
				title={formatDayLabel(date)}
				titleClassName="today-title"
				trailing={
					<button
						type="button"
						className={
							"today-day-type" + (dayType === "rest" ? " is-rest" : "")
						}
						aria-label={`Day type: ${dayType === "rest" ? "Rest day" : "Training day"}`}
						disabled={dayTypeSaving || Boolean(errorNutrition)}
						onClick={toggleDayType}
					>
						<span className="today-day-type-label" aria-hidden="true">
							{dayType === "rest" ? "Rest" : "Training"}
						</span>
						<span className="today-day-type-knob" aria-hidden="true">
							{dayType === "rest" ? (
								<Moon key="rest" size={13} className="icon-swap" />
							) : (
								<Dumbbell key="training" size={13} className="icon-swap" />
							)}
						</span>
					</button>
				}
			/>

			<div className="today-day ios-swipe" {...swipe}>
				<DailyProgressBar
					caloriesCurrent={totals.calories}
					caloriesGoal={totals.calorieGoal}
					proteinCurrent={totals.protein}
					proteinGoal={totals.proteinGoal}
					stepsCurrent={totals.steps}
					stepsGoal={totals.stepsGoal}
				/>

				<div className="weekly-content-layout">
					<div className="weekly-main-col">
						{/* WEIGHT + STEPS: one row each — tap to edit, swipe to delete */}
						<div className="section-box today-daily-rows">
							{errorWeight ? (
								<div className="today-row">
									<StatusRow
										status="empty"
										title="Weight"
										detail="Not loaded."
									/>
								</div>
							) : todayWeightEntry ? (
								<SwipeRow
									label="Weight"
									openLabel="Edit weight"
									className="today-row"
									onOpen={() => {
										setEditingEntry(todayWeightEntry);
										setModal("weight");
									}}
									onDelete={() =>
										deleteWithUndo({
											remove: () =>
												api.delete(`/weight/${todayWeightEntry.id}`),
											message: "Weight deleted",
											refresh: refetchWeight,
										})
									}
								>
									<StatusRow
										status="done"
										title="Weight"
										detail={toDisplay(todayWeightEntry.weightLbs) + " " + unit}
									/>
								</SwipeRow>
							) : (
								<AddRow
									title="Weight"
									label="+ Add weight"
									className="today-row"
									onClick={() => {
										setEditingEntry(null);
										setModal("weight");
									}}
								/>
							)}

							{errorSteps ? (
								<div className="today-row">
									<StatusRow
										status="empty"
										title="Steps"
										detail="Not loaded."
									/>
								</div>
							) : todayStepEntry ? (
								<SwipeRow
									label="Steps"
									openLabel="Edit steps"
									className="today-row"
									onOpen={() => {
										setEditingEntry(todayStepEntry);
										setModal("steps");
									}}
									onDelete={() =>
										deleteWithUndo({
											remove: () => api.delete(`/steps/${todayStepEntry.id}`),
											message: "Steps deleted",
											refresh: refetchSteps,
										})
									}
								>
									<StatusRow
										status="done"
										title="Steps"
										detail={`${todayStepEntry.steps.toLocaleString()} steps`}
									/>
								</SwipeRow>
							) : (
								<AddRow
									title="Steps"
									label="+ Add steps"
									className="today-row"
									onClick={() => {
										setEditingEntry(null);
										setModal("steps");
									}}
								/>
							)}
						</div>

						{/* WORKOUT */}
						<div className="section-box">
							<div
								className="section-header"
								{...(todayWorkoutEntry && workoutLongPress)}
							>
								<span className="section-title">
									Workout
									{todayWorkoutEntry?.sessionName && (
										<span className="workout-session-name">
											{todayWorkoutEntry.sessionName}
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
												onClick={() => setRenamingSession(false)}
												disabled={renameSaving}
											>
												&times;
											</button>
										</>
									) : todayWorkoutEntry ? (
										<>
											{exerciseGroups.length > 0 && (
												<span className="section-header-meta">
													{exerciseSummary(todayWorkoutEntry.exerciseSets)}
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
															setRenameValue(
																todayWorkoutEntry.sessionName ?? "",
															);
															setRenamingSession(true);
														},
													},
													{
														label: "Edit Workout",
														onSelect: () => openWorkoutModal(),
														hidden: !hasSingleWorkoutSession,
													},
													{
														label: "Delete Workout",
														destructive: true,
														onSelect: () =>
															deleteWithUndo({
																remove: () =>
																	api.delete(
																		`/workouts/${todayWorkoutEntry.id}`,
																	),
																message: "Workout deleted",
																refresh: refreshWorkouts,
															}),
													},
												]}
											/>
										</>
									) : null}
								</div>
							</div>
							{errorWorkouts ? (
								<div className="section-body">
									<span className="muted">Not loaded.</span>
								</div>
							) : !todayWorkoutEntry ? (
								<AddRow
									title="No workout yet"
									label="Start workout"
									action="Start"
									className="today-row"
									onClick={() => openWorkoutModal()}
								/>
							) : (
								<div className="status-rows">
									{exerciseGroups.length === 0 && (
										<div className="status-row-static">
											<StatusRow status="empty" title="No exercises yet" />
										</div>
									)}
									{exerciseGroups.map((g) => {
										const groupTuple = tupleForGroup(g);
										const todayBest = todayBestByExercise[g.name];
										const allTimePR = prMap[g.name];
										const isBestOfDay =
											comparePRTuple(groupTuple, todayBest) === 0;
										const beatsAllTime =
											allTimePR == null ||
											comparePRTuple(todayBest, allTimePR) >= 0;
										// No badges until PRs arrive, or every lift would look like one.
										const isPR = !loadingPRs && isBestOfDay && beatsAllTime;
										const sessionId =
											g.sets[0]._sessionId ?? todayWorkoutEntry.id;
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
															todayWorkoutEntry.exerciseSets,
															g.name,
															sessionId,
														),
													})
												}
												onDelete={() =>
													deleteWithUndo({
														remove: () =>
															api.delete(`/workouts/${sessionId}/exercises`, {
																params: { name: g.name },
															}),
														message: `${g.name} deleted`,
														refresh: refreshWorkouts,
													})
												}
											>
												<ExerciseRow
													name={g.name}
													weight={g.weight}
													sets={g.sets}
													bodyweight={g.bodyweight}
													addedWeightLbs={g.addedWeightLbs}
													isPR={isPR}
												/>
											</SwipeRow>
										);
									})}
									{editableWorkoutSession && (
										<div className="status-rows-footer">
											<button
												type="button"
												className="status-add-chip"
												onClick={() => openWorkoutModal({ appendBlank: true })}
											>
												<CirclePlus size={20} aria-hidden="true" />
												Add Exercise
											</button>
										</div>
									)}
								</div>
							)}
						</div>

						{/* NUTRITION */}
						<div className="section-box">
							<div
								className="section-header"
								{...(todayNutritionEntry && nutritionLongPress)}
							>
								<span className="section-title">Nutrition</span>
								<div className="btn-actions">
									{todayNutritionEntry?.meals?.length > 0 && (
										<span className="section-header-meta">
											{totals.calories.toLocaleString()} kcal · {totals.protein}{" "}
											g
										</span>
									)}
									{todayNutritionEntry && (
										<MoreMenu
											label="More actions for nutrition"
											open={nutritionMenuOpen}
											onOpenChange={setNutritionMenuOpen}
											items={[
												{
													label: "Edit Day",
													onSelect: () => {
														setEditingEntry(todayNutritionEntry);
														setModal("dayinfo");
													},
												},
												{
													label: "Delete Nutrition Log",
													destructive: true,
													onSelect: () =>
														deleteWithUndo({
															remove: () =>
																api.delete(
																	`/nutrition/${todayNutritionEntry.id}`,
																),
															message: "Nutrition log deleted",
															refresh: refetchNutrition,
														}),
												},
											]}
										/>
									)}
								</div>
							</div>
							{errorNutrition ? (
								<div className="section-body">
									<span className="muted">Not loaded.</span>
								</div>
							) : (
								<MealCards
									nutritionEntry={todayNutritionEntry ?? null}
									nutritionData={nutritionData}
									getOrCreateNutritionLogId={getOrCreateNutritionLogId}
									onSaved={refetchNutrition}
								/>
							)}
						</div>
					</div>
				</div>
			</div>

			{daysBack > 0 && (
				<button
					type="button"
					className="today-back-fab"
					onClick={() => setDaysBack(0)}
				>
					<CornerUpRight size={16} aria-hidden="true" />
					Back to Today
				</button>
			)}

			{/* Modals */}
			{modal === "weight" && (
				<WeightModal
					prefillDate={date}
					existing={editingEntry}
					onClose={closeModal}
					onSaved={refetchWeight}
				/>
			)}
			{modal === "steps" && (
				<StepsModal
					prefillDate={date}
					existing={editingEntry}
					onClose={closeModal}
					onSaved={refetchSteps}
				/>
			)}
			{modal === "workout" && (
				<WorkoutBuilderModal
					prefillDate={date}
					existingSession={todayWorkoutEntry ? editableWorkoutSession : null}
					appendBlankExercise={appendBlankExercise}
					onClose={closeModal}
					onSaved={() => {
						refetchWorkouts();
						refetchPRs();
					}}
				/>
			)}
			{modal === "dayinfo" && (
				<DayInfoModal
					prefillDate={date}
					existing={editingEntry}
					onClose={closeModal}
					onSaved={refetchNutrition}
				/>
			)}
			{editExercise && (
				<EditExerciseModal
					sessionId={editExercise.sessionId}
					exerciseName={editExercise.name}
					exerciseSets={editExercise.sets}
					sessionDate={date}
					lastSets={lastTimeSets(
						workoutData,
						editExercise.name,
						date,
						editExercise.sessionId,
					)}
					bodyWeight={bodyWeightOn(weightData, date)}
					onWeightLogged={refetchWeight}
					onClose={() => setEditExercise(null)}
					onSaved={refetchWorkouts}
				/>
			)}
		</div>
	);
}
