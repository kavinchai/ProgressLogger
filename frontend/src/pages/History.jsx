import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronRight, Dumbbell } from "lucide-react";
import { tapSelection } from "../native/haptics";
import useWeightLog from "../hooks/useWeightLog";
import useNutrition from "../hooks/useNutrition";
import useWorkouts from "../hooks/useWorkouts";
import useSteps from "../hooks/useSteps";
import useUserProfile from "../hooks/useUserProfile";
import useWeightUnit from "../hooks/useWeightUnit";
import useSwipe from "../hooks/useSwipe";
import DayDetail from "../components/DayDetail";
import Modal from "../components/Modal";
import { PageHeader, SegmentedControl } from "../components/ios/Ios";
import {
	DailyBarChart,
	WeightTrendChart,
	WorkoutGrid,
} from "../components/HistoryCharts";
import {
	addDays,
	formatDate,
	formatDayLabel,
	localDateStr,
	shortDate,
} from "../utils/date";
import { buildDayRows } from "../utils/stats";
import { RANGE_OPTIONS, rangeDaysFor } from "../utils/dateRange";
import {
	datesBetween,
	calendarWeeks,
	ringProgress,
	weeklyAverages,
	workoutCountsByDate,
} from "../utils/history";
import "./History.css";

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];
const DAYS = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];
const STEPS_GOAL = 10000;
const CHIPS = [
	{ key: "calories", label: "Calories" },
	{ key: "protein", label: "Protein" },
	{ key: "workout", label: "Workout" },
	{ key: "weight", label: "Weight" },
	{ key: "steps", label: "Steps" },
];
// Ring and bar measures, outermost ring first.
const GOAL_METRICS = ["calories", "protein", "steps"];
const RADII = [20, 15.5, 11];
const DEFAULT_SHOW = { calories: true, protein: true, workout: true };
const VIEW_KEY = "history-view";
const SHOW_KEY = "history-show";

function loadShow() {
	try {
		return JSON.parse(localStorage.getItem(SHOW_KEY)) ?? DEFAULT_SHOW;
	} catch {
		return DEFAULT_SHOW;
	}
}

function initialView(pathname) {
	if (pathname.startsWith("/history/weekly")) return "week";
	if (pathname.startsWith("/history/total")) return "month";
	return localStorage.getItem(VIEW_KEY) === "week" ? "week" : "month";
}

const fmt = (n) => (n == null ? "--" : Math.round(n).toLocaleString());
const longDay = (iso) => {
	const [, m, d] = iso.split("-").map(Number);
	return `${DAYS[new Date(`${iso}T12:00:00`).getDay()]}, ${MONTHS[m - 1]} ${d}`;
};
const monthDay = (iso) => formatDayLabel(iso).slice(5); // "Apr 12"
// "Apr 12 – 18", or "Mar 29 – Apr 4" across two months.
const weekTitle = (start, end) =>
	start.slice(0, 7) === end.slice(0, 7)
		? `${monthDay(start)} – ${Number(end.slice(8))}`
		: `${monthDay(start)} – ${monthDay(end)}`;
const weekStart = (iso) => addDays(iso, -new Date(`${iso}T12:00:00`).getDay());
const shiftMonth = (ym, n) => {
	const [y, m] = ym.split("-").map(Number);
	return localDateStr(new Date(y, m - 1 + n, 1)).slice(0, 7);
};

export default function History() {
	const { pathname } = useLocation();
	const { data: weightData, refetch: refetchWeight } = useWeightLog();
	const { data: nutritionData, refetch: refetchNutrition } = useNutrition();
	const { data: workoutData, refetch: refetchWorkouts } = useWorkouts();
	const { data: stepData, refetch: refetchSteps } = useSteps();
	const { goals } = useUserProfile();
	const { unit, toDisplay } = useWeightUnit();

	const today = localDateStr(new Date());
	const [view, setView] = useState(() => initialView(pathname));
	const [show, setShow] = useState(loadShow);
	const [selected, setSelected] = useState(today);
	const [month, setMonth] = useState(today.slice(0, 7));
	const [sheetOpen, setSheetOpen] = useState(false);
	const [range, setRange] = useState("3M");
	const week = view === "week";

	useEffect(() => {
		localStorage.setItem(VIEW_KEY, view);
	}, [view]);
	useEffect(() => {
		localStorage.setItem(SHOW_KEY, JSON.stringify(show));
	}, [show]);

	function goToday() {
		setSelected(today);
		setMonth(today.slice(0, 7));
	}

	// Tapping History in the tab bar again comes back to today.
	useEffect(() => {
		const backToToday = (e) => {
			if (e.detail !== "/history") return;
			setSelected(today);
			setMonth(today.slice(0, 7));
		};
		window.addEventListener("tab-reselect", backToToday);
		return () => window.removeEventListener("tab-reselect", backToToday);
	}, [today]);

	const allDates = [
		...new Set([
			...weightData.map((x) => x.logDate),
			...nutritionData.map((x) => x.logDate),
			...workoutData.map((x) => x.sessionDate),
			...stepData.map((x) => x.logDate),
		]),
	].sort((a, b) => b.localeCompare(a));
	const rows = buildDayRows(
		allDates,
		weightData,
		nutritionData,
		workoutData,
		stepData,
	);
	const byDate = new Map(rows.map((r) => [r.date, r]));
	const rowFor = (date) => byDate.get(date) ?? { date };

	const goalFor = (key, row) => {
		if (key === "calories") {
			return row.nutritionEntry?.dayType === "rest"
				? goals.calorieTargetRest
				: goals.calorieTargetTraining;
		}
		if (key === "protein") return goals.proteinTarget;
		return goals.stepsTarget ?? STEPS_GOAL;
	};
	const goalKeys = GOAL_METRICS.filter((k) => show[k]);

	// ── Calendar ────────────────────────────────────────────────────────────
	const weeks = calendarWeeks(month);
	const selectedWeek = weeks.findIndex((w) => w.includes(selected));
	const weekDays = weeks[Math.max(0, selectedWeek)];
	const [year, monthNum] = month.split("-");

	const canNext = week
		? weekStart(selected) < weekStart(today)
		: month < today.slice(0, 7);

	function step(dir) {
		if (week) {
			let next = addDays(selected, 7 * dir);
			if (next > today) next = today;
			setSelected(next);
			setMonth(next.slice(0, 7));
		} else {
			const next = shiftMonth(month, dir);
			setMonth(next);
			setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
		}
	}

	function toggleView() {
		setMonth(selected.slice(0, 7));
		setView(week ? "month" : "week");
	}

	// A faded day from the month before or after jumps to its month.
	function pick(date) {
		setSelected(date);
		setMonth(date.slice(0, 7));
	}

	const swipe = useSwipe({
		onLeft: () => canNext && step(1),
		onRight: () => step(-1),
		canLeft: canNext,
	});

	const selectedRow = rowFor(selected);
	const logged =
		selectedRow.calories != null ||
		selectedRow.protein != null ||
		selectedRow.steps != null ||
		selectedRow.weight != null ||
		selectedRow.workout != null;

	// ── Trends over the chosen range ────────────────────────────────────────
	const rangeDays = rangeDaysFor(range);
	const trendStart =
		rangeDays == null
			? (allDates[allDates.length - 1] ?? today)
			: addDays(today, -rangeDays + 1);
	const trendRows = datesBetween(trendStart, today).map(rowFor);
	const weightTrend = trendRows
		.filter((r) => r.weight != null)
		.map((r) => ({
			label: formatDate(r.date),
			value: Number(toDisplay(r.weight)),
		}));
	const caloriesPerWeek = weeklyAverages(trendRows, "calories").map((w) => ({
		label: formatDate(w.weekStart),
		value: w.value,
	}));
	const counts = workoutCountsByDate(workoutData);
	const gridDays = datesBetween(weekStart(trendStart), today).map((date) => ({
		date,
		count: counts.get(date) ?? 0,
	}));

	const title = week ? (
		weekTitle(weekDays[0], weekDays[6])
	) : (
		<>
			{MONTHS[Number(monthNum) - 1]} <span className="hcal-year">{year}</span>
		</>
	);

	return (
		<div className={"hcal-page" + (week ? " is-week" : "")}>
			<PageHeader
				title={title}
				titleClassName="hcal-title"
				trailing={
					<>
						{selected !== today && (
							<button type="button" className="hcal-today" onClick={goToday}>
								Today
							</button>
						)}
						<button
							type="button"
							className="hcal-switch"
							aria-label={week ? "Show month" : "Show week"}
							onClick={() => {
								tapSelection();
								toggleView();
							}}
						>
							<svg
								viewBox="0 0 24 24"
								aria-hidden="true"
								className="hcal-icon-bars"
							>
								<path d="M6 20V11M12 20V4M18 20v-6" />
							</svg>
							<svg
								viewBox="0 0 24 24"
								aria-hidden="true"
								className="hcal-icon-grid"
							>
								<rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
								<path d="M3.5 9.5h17M3.5 14.5h17M9.2 3.5v17M14.8 3.5v17" />
							</svg>
						</button>
					</>
				}
			/>

			<div className="hcal-chips" role="group" aria-label="Show on calendar">
				{CHIPS.map((c) => (
					<button
						key={c.key}
						type="button"
						className={`hcal-chip hcal-chip--${c.key}`}
						aria-pressed={!!show[c.key]}
						onClick={() => {
							tapSelection();
							setShow((s) => ({ ...s, [c.key]: !s[c.key] }));
						}}
					>
						<span className="hcal-chip-dot" aria-hidden="true" />
						{c.label}
					</button>
				))}
			</div>

			<div className="hcal-panel">
				<div className="hcal-body ios-swipe" {...swipe}>
					<div className="hcal-dows" aria-hidden="true">
						{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
							<span key={i}>{d}</span>
						))}
					</div>
					{weeks.map((days, i) => (
						<div
							key={days[0]}
							className={
								"hcal-week" +
								(i === selectedWeek ? " is-selected" : "") +
								(week && i !== selectedWeek ? " is-folded" : "")
							}
						>
							{days.map((date) => {
								const row = rowFor(date);
								const outside = date.slice(0, 7) !== month;
								const faded = outside && !(week && i === selectedWeek);
								const future = date > today;
								const parts = [];
								if (row.calories != null)
									parts.push(`${fmt(row.calories)} kcal`);
								if (row.protein != null)
									parts.push(`${fmt(row.protein)} g protein`);
								if (row.workout) parts.push(`workout: ${row.workout}`);
								const label = parts.length
									? `${shortDate(date)}: ${parts.join(", ")}`
									: shortDate(date);
								return (
									<button
										key={date}
										type="button"
										data-testid={`calendar-day-${date}`}
										className={
											"hcal-day" +
											(faded ? " is-outside" : "") +
											(date === today ? " is-today" : "") +
											(date === selected ? " is-picked" : "")
										}
										aria-label={label}
										aria-pressed={date === selected}
										aria-current={date === today ? "date" : undefined}
										disabled={future}
										onClick={() => pick(date)}
									>
										<span className="hcal-day-face">
											<svg
												viewBox="0 0 44 44"
												className="hcal-rings"
												aria-hidden="true"
											>
												{!future &&
													goalKeys.map((k, j) => {
														const r = RADII[j];
														const p = ringProgress(row[k], goalFor(k, row));
														const c = 2 * Math.PI * r;
														return (
															<g key={k} className={`hcal-ring--${k}`}>
																<circle
																	className="hcal-track"
																	cx="22"
																	cy="22"
																	r={r}
																/>
																{p > 0 && (
																	<circle
																		className="hcal-fill"
																		data-ring={k}
																		data-progress={String(
																			Math.round(p * 100) / 100,
																		)}
																		cx="22"
																		cy="22"
																		r={r}
																		strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`}
																	/>
																)}
															</g>
														);
													})}
											</svg>
											<span className="hcal-num">{Number(date.slice(8))}</span>
										</span>
										<span className="hcal-meta" aria-hidden="true">
											{show.workout && row.workout && (
												<span className="hcal-dot" />
											)}
											{show.weight && row.weight != null && (
												<span>{toDisplay(row.weight)}</span>
											)}
										</span>
									</button>
								);
							})}
						</div>
					))}

					<div className="hcal-chart" role="group" aria-label="Week chart">
						{goalKeys.length > 0 && <span className="hcal-goal">Goal</span>}
						{weekDays.map((date) => {
							const row = rowFor(date);
							return (
								<button
									key={date}
									type="button"
									className={
										"hcal-col" + (date === selected ? " is-picked" : "")
									}
									aria-label={formatDayLabel(date)}
									disabled={date > today}
									tabIndex={week ? undefined : -1}
									onClick={() => pick(date)}
								>
									<span className="hcal-bars">
										{goalKeys.map((k) => {
											const goal = goalFor(k, row);
											const v = row[k];
											// Scaled so the goal sits just under the top; a little always shows.
											const h =
												v == null || !goal
													? 0
													: Math.max(0.03, Math.min(1.15, v / goal) / 1.15);
											return (
												<span
													key={k}
													data-bar={k}
													className={`hcal-bar hcal-bar--${k}`}
													style={{ "--h": h }}
												/>
											);
										})}
									</span>
									<span
										className={
											"hcal-badge" + (show.workout && row.workout ? " on" : "")
										}
										aria-hidden="true"
									>
										<Dumbbell size={11} strokeWidth={2.6} />
									</span>
									<span className="hcal-col-weight" aria-hidden="true">
										{show.weight && row.weight != null
											? toDisplay(row.weight)
											: ""}
									</span>
								</button>
							);
						})}
					</div>
				</div>
			</div>

			<section className="hcal-card-wrap" aria-label="Selected day">
				<button
					type="button"
					className="hcal-card"
					disabled={selected > today}
					onClick={() => setSheetOpen(true)}
				>
					<span className="hcal-card-head">
						<span className="hcal-card-title">
							{longDay(selected)}
							{selected === today && " · Today"}
						</span>
						<span className="hcal-card-more">
							{logged ? "Details" : "Add"}
							<ChevronRight size={16} aria-hidden="true" />
						</span>
					</span>
					{logged ? (
						<span className="hcal-tiles">
							<Tile
								k="calories"
								label="Calories"
								value={fmt(selectedRow.calories)}
								sub={`/ ${fmt(goalFor("calories", selectedRow))} kcal`}
							/>
							<Tile
								k="protein"
								label="Protein"
								value={
									selectedRow.protein == null
										? "--"
										: `${fmt(selectedRow.protein)} g`
								}
								sub={`/ ${goals.proteinTarget} g`}
							/>
							<Tile
								k="workout"
								label="Workout"
								value={selectedRow.workout ?? "Rest"}
							/>
							<Tile
								k="weight"
								label="Weight"
								value={
									selectedRow.weight == null
										? "--"
										: String(toDisplay(selectedRow.weight))
								}
								sub={selectedRow.weight == null ? "" : unit}
							/>
							<Tile
								k="steps"
								label="Steps"
								value={fmt(selectedRow.steps)}
								sub={`/ ${fmt(goalFor("steps", selectedRow))}`}
							/>
						</span>
					) : (
						<span className="hcal-card-empty">Nothing logged this day.</span>
					)}
				</button>
			</section>

			{sheetOpen && (
				<Modal
					title={formatDayLabel(selected)}
					onClose={() => setSheetOpen(false)}
				>
					<DayDetail
						key={selected}
						date={selected}
						weightEntry={selectedRow.weightEntry}
						nutritionEntry={selectedRow.nutritionEntry}
						nutritionData={nutritionData}
						workoutEntry={selectedRow.workoutEntry}
						stepEntry={selectedRow.stepEntry}
						onRefetchW={refetchWeight}
						onRefetchN={refetchNutrition}
						onRefetchWo={refetchWorkouts}
						onRefetchS={refetchSteps}
						showDelete={true}
					/>
				</Modal>
			)}

			<h2 className="ios-section-header history-trends-title">Trends</h2>
			<SegmentedControl
				label="Time range"
				className="history-trends-range"
				options={RANGE_OPTIONS.map((r) => ({ value: r.key, label: r.label }))}
				value={range}
				onChange={setRange}
			/>
			<div className="history-charts history-charts--stacked">
				<WeightTrendChart title="Weight trend" data={weightTrend} unit={unit} />
				<DailyBarChart
					title="Avg calories per week"
					data={caloriesPerWeek}
					goal={goals.calorieTargetTraining}
					color="#d4934e"
					unit="kcal"
				/>
				<WorkoutGrid title="Workout consistency" days={gridDays} />
			</div>
		</div>
	);
}

function Tile({ k, label, value, sub }) {
	return (
		<span className={`hcal-tile hcal-tile--${k}`}>
			<span className="hcal-tile-label">
				<span className="hcal-tile-dot" aria-hidden="true" />
				{label}
			</span>
			<span className="hcal-tile-value">
				<span>{value}</span>
				{sub && <small> {sub}</small>}
			</span>
		</span>
	);
}
