import { useEffect, useState } from "react";
import { CornerUpRight, Dumbbell, Moon } from "lucide-react";
import { tapSelection } from "../native/haptics";
import { PageHeader } from "../components/ios/Ios";
import api from "../api";
import useWeightLog from "../hooks/useWeightLog";
import useNutrition from "../hooks/useNutrition";
import useWorkouts from "../hooks/useWorkouts";
import useSteps from "../hooks/useSteps";
import useUserProfile from "../hooks/useUserProfile";
import usePRs from "../hooks/usePRs";
import DailyProgressBar from "../components/DailyProgressBar";
import DayDetail from "../components/DayDetail";
import WeekStrip from "../components/WeekStrip";
import SwipeHint from "../components/SwipeHint";
import GoalsSetup from "../components/GoalsSetup";
import useWidgetTapStore from "../store/widgetTapStore";
import useSwipeHint from "../hooks/useSwipeHint";
import { useToast } from "../components/Toast";
import { errorMessage } from "../utils/errors";
import { mergeWorkoutSessions } from "../utils/stats";
import useToday from "../hooks/useToday";
import useSwipe from "../hooks/useSwipe";
import { dayTypeOf, todayTotals } from "../utils/widget";
import { addDays, formatDayLabel } from "../utils/date";
import "./Today.css";

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Today() {
	const TODAY = useToday();
	// Swipe right for earlier days; 0 is today, never later.
	const [daysBack, setDaysBack] = useState(0);
	const date = daysBack === 0 ? TODAY : addDays(TODAY, -daysBack);
	const [hintShown, hideHint] = useSwipeHint("hint.swipeToday");
	const swipe = useSwipe({
		onRight: () => {
			hideHint();
			setDaysBack((d) => d + 1);
		},
		onLeft: () => {
			hideHint();
			setDaysBack((d) => Math.max(0, d - 1));
		},
		canLeft: daysBack > 0,
	});
	// A day picked in the week strip, as days before today.
	const pickDay = (day) =>
		setDaysBack(
			Math.max(
				0,
				Math.round(
					(new Date(`${TODAY}T12:00:00`) - new Date(`${day}T12:00:00`)) /
						86400000,
				),
			),
		);
	// Tapping the Today tab while on this page jumps back to today.
	useEffect(() => {
		const backToToday = (e) => e.detail === "/today" && setDaysBack(0);
		window.addEventListener("tab-reselect", backToToday);
		return () => window.removeEventListener("tab-reselect", backToToday);
	}, []);
	// A tapped widget is about today, whichever day is showing.
	const widgetSheet = useWidgetTapStore((s) => s.sheet);
	useEffect(() => {
		if (widgetSheet) setDaysBack(0);
	}, [widgetSheet]);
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
	const profile = useUserProfile();
	const { goals, loading: loadingProfile } = profile;
	const {
		data: prsData,
		refetch: refetchPRs,
		loading: loadingPRs,
		error: errorPRs,
	} = usePRs();
	const toast = useToast();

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

	const todayWeightEntry = weightData.find((w) => w.logDate === date);
	const todayWorkoutSessions = workoutData.filter(
		(w) => w.sessionDate === date,
	);
	const todayWorkoutEntry = mergeWorkoutSessions(todayWorkoutSessions);
	const todayNutritionEntry = nutritionData.find((n) => n.logDate === date);
	const todayStepEntry = stepData.find((s) => s.logDate === date);
	const totals = todayTotals({
		today: date,
		nutritionEntry: todayNutritionEntry,
		stepEntry: todayStepEntry,
		goals,
		trained: Boolean(todayWorkoutEntry),
	});
	const dayType = dayTypeOf(todayNutritionEntry, Boolean(todayWorkoutEntry));

	const [dayTypeSaving, setDayTypeSaving] = useState(false);

	// A change to the workouts can make or break a PR.
	function refreshWorkouts() {
		refetchWorkouts();
		refetchPRs();
	}

	async function toggleDayType() {
		if (dayTypeSaving) return;
		tapSelection();
		setDayTypeSaving(true);
		const next = dayType === "training" ? "rest" : "training";
		try {
			await api.post("/nutrition", {
				logDate: date,
				dayType: next,
			});
			refetchNutrition();
		} catch (err) {
			toast.error(errorMessage(err, "Couldn't change the day type."));
		} finally {
			setDayTypeSaving(false);
		}
	}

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

			<WeekStrip
				date={date}
				today={TODAY}
				nutrition={nutritionData}
				steps={stepData}
				goals={goals}
				onPick={pickDay}
				onSwipe={hideHint}
			/>
			{hintShown && <SwipeHint unit="days" both={daysBack > 0} />}
			{daysBack === 0 && !errorWorkouts && !errorNutrition && (
				<GoalsSetup
					profile={profile}
					today={TODAY}
					workouts={workoutData}
					nutrition={nutritionData}
					weights={weightData}
				/>
			)}

			<div className="today-day ios-swipe" {...swipe}>
				<DailyProgressBar
					caloriesCurrent={totals.calories}
					caloriesGoal={totals.calorieGoal}
					proteinCurrent={totals.protein}
					proteinGoal={totals.proteinGoal}
					stepsCurrent={totals.steps}
					stepsGoal={totals.stepsGoal}
				/>

				<DayDetail
					date={date}
					weightEntry={todayWeightEntry}
					nutritionEntry={todayNutritionEntry}
					nutritionData={nutritionData}
					workoutEntry={todayWorkoutEntry}
					stepEntry={todayStepEntry}
					onRefetchW={refetchWeight}
					onRefetchN={refetchNutrition}
					onRefetchWo={refreshWorkouts}
					onRefetchS={refetchSteps}
					workouts={workoutData}
					weights={weightData}
					// No badges until PRs arrive, or every lift would look like one.
					prs={loadingPRs ? null : prsData}
					openSheet={daysBack === 0 ? widgetSheet : null}
					onSheetOpened={() => useWidgetTapStore.setState({ sheet: null })}
					loadErrors={{
						weight: errorWeight,
						steps: errorSteps,
						workouts: errorWorkouts,
						nutrition: errorNutrition,
					}}
				/>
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
		</div>
	);
}
