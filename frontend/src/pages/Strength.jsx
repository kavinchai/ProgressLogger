import { useState, useMemo, lazy, Suspense } from "react";
import useFetch from "../hooks/useFetch";
import useWeightUnit from "../hooks/useWeightUnit";
import { formatDate, localDateStr } from "../utils/date";
import { niceTicks, timeTicks } from "../utils/chartTicks";
import { ListFilter } from "lucide-react";
import { rangeDaysFor, filterByRange, RANGE_OPTIONS } from "../utils/dateRange";
import {
	ListGroup,
	ListRow,
	PageHeader,
	PullDownMenu,
	SegmentedControl,
} from "../components/ios/Ios";
import ChooseLiftsModal from "../components/ChooseLiftsModal";
import { loadChosen, saveChosen, sortLifts } from "../utils/chosenLifts";
import { remove } from "../utils/storage";
import { navTransition } from "../utils/navTransition";
import { clock, distanceUnit, fromMeters } from "../utils/activity";
import "./Strength.css";

const StrengthLineChart = lazy(
	() => import("../components/charts/StrengthLineChart"),
);

// ── helpers ───────────────────────────────────────────────────────────────────

function daysSince(dateStr) {
	const date = new Date(dateStr + "T00:00:00");
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return Math.round((today.getTime() - date.getTime()) / 86400000);
}

function lastTrainedLabel(dateStr) {
	const n = daysSince(dateStr);
	if (n <= 0) return "today";
	if (n === 1) return "yesterday";
	return `${n} days ago`;
}

// How an exercise is scored: "lift" (heaviest weight), "bw" (most reps in a
// set, for pull-ups), "time" (longest hold) or "distance" (a run's distance).
const modeOf = (exercise) =>
	exercise.kind === "time" || exercise.kind === "distance"
		? exercise.kind
		: exercise.bodyweight
			? "bw"
			: "lift";

// A session's score in its mode: lbs, reps, seconds or meters.
function score(s, mode) {
	if (mode === "bw") return Number(s.maxReps ?? 0);
	if (mode === "time") return Number(s.durationSeconds ?? 0);
	if (mode === "distance") return Number(s.distanceMeters ?? 0);
	return Number(s.maxWeightLbs);
}

// A score as shown: weights in the chosen unit, distances in mi/km (`dUnit`).
function shown(value, mode, toDisplay, dUnit) {
	if (mode === "lift") return toDisplay(value);
	if (mode === "distance") return fromMeters(value, dUnit);
	return value;
}

// What a shown score is counted in.
function unitFor(mode, weightUnit, dUnit) {
	return { bw: "reps", time: "sec", distance: dUnit }[mode] ?? weightUnit;
}

// A score in words: holds as a clock ("1:15"), everything else with its unit.
function amount(value, unit, mode) {
	return mode === "time" ? clock(value) : `${value} ${unit}`;
}

// Roll up sessions to one entry per date (the best score that day wins).
function rollupByDate(sessions, mode = "lift") {
	const byDate = {};
	sessions.forEach((s) => {
		const existing = byDate[s.sessionDate];
		if (!existing || score(s, mode) > score(existing, mode)) {
			byDate[s.sessionDate] = s;
		}
	});
	return Object.values(byDate).sort((a, b) =>
		a.sessionDate.localeCompare(b.sessionDate),
	);
}

// Reps gained in the best set from the first day to the last, for a lift whose
// weight didn't change.
function repsGained(byDate, mode) {
	const [first, last] = [byDate[0], byDate[byDate.length - 1]];
	if (mode !== "lift" || score(first, mode) !== score(last, mode)) return 0;
	return (last.maxReps ?? 0) - (first.maxReps ?? 0);
}

/** The most one rep of any set comes to (Epley's formula), in lbs. */
function estimatedMax(sessions) {
	return Math.max(
		...sessions.map((s) => {
			const reps = s.maxReps ?? 0;
			const more = reps > 1 ? 1 + reps / 30 : reps;
			return Number(s.maxWeightLbs) * more;
		}),
	);
}

function computeStats(sessions, toDisplay, mode = "lift", dUnit = "mi") {
	if (!sessions.length) return null;
	const byDate = rollupByDate(sessions, mode);
	const first = byDate[0];
	const last = byDate[byDate.length - 1];
	const best = Math.max(...byDate.map((s) => score(s, mode)));
	// Of the days at the best score, the first with the most reps.
	const pr = byDate
		.filter((s) => score(s, mode) === best)
		.reduce((a, b) => ((b.maxReps ?? 0) > (a.maxReps ?? 0) ? b : a));
	const change = score(last, mode) - score(first, mode);
	return {
		currentMax: shown(best, mode, toDisplay, dUnit),
		sessions: byDate.length,
		improvement: Math.round(shown(change, mode, toDisplay, dUnit) * 10) / 10,
		repsGained: repsGained(byDate, mode),
		oneRepMax:
			mode === "lift" ? Math.round(toDisplay(estimatedMax(sessions))) : 0,
		lastTrained: lastTrainedLabel(last.sessionDate),
		prDate: pr.sessionDate,
		prScore: best,
	};
}

// ── chart ─────────────────────────────────────────────────────────────────────

function StrengthChart({ sessions, prScore, unit, toDisplay, mode, dUnit }) {
	const byDate = rollupByDate(sessions, mode);
	const chartData = byDate.map((s) => ({
		t: Date.parse(`${s.sessionDate}T12:00:00`),
		label: formatDate(s.sessionDate),
		weight: shown(score(s, mode), mode, toDisplay, dUnit),
		isPR: score(s, mode) === prScore,
	}));
	if (!chartData.length) return null;
	const vals = chartData.map((d) => d.weight);
	const minVal = Math.min(...vals);
	const maxVal = Math.max(...vals);
	const pad = (maxVal - minVal) * 0.15 || 5;
	const yTicks = niceTicks(Math.max(minVal - pad, 0), maxVal + pad);
	const xTicks = timeTicks(chartData[0].t, chartData[chartData.length - 1].t);

	return (
		<Suspense fallback={<div style={{ height: 240 }} />}>
			<StrengthLineChart
				chartData={chartData}
				yTicks={yTicks}
				xTicks={xTicks}
				dateLabel={(t) => formatDate(localDateStr(new Date(t)))}
				unit={unit}
				valueLabel={mode === "time" ? clock : undefined}
			/>
		</Suspense>
	);
}

// ── stat card ─────────────────────────────────────────────────────────────────

// ── chosen lifts ──────────────────────────────────────────────────────────────

const STORAGE_KEY = "strength.chosenLifts";

const RANGE_WORDS = {
	"4W": "last 4 weeks",
	"3M": "last 3 months",
	"6M": "last 6 months",
	ALL: "all time",
};

// "No change in 3 months" when a lift held steady.
const RANGE_IN = {
	"4W": "in 4 weeks",
	"3M": "in 3 months",
	"6M": "in 6 months",
	ALL: "overall",
};

const RANGE_MENU_LABELS = {
	"4W": "4 Weeks",
	"3M": "3 Months",
	"6M": "6 Months",
	ALL: "All Time",
};

const SORTS = [
	{ key: "recent", label: "Recent" },
	{ key: "change", label: "Biggest Change" },
	{ key: "az", label: "Name" },
];

// Card summary for one exercise over the selected range. A lift with no
// sessions in range is `stale`: it shows its all-time max and no change.
function summarize(exercise, rangeDays, toDisplay, weightUnit) {
	const mode = modeOf(exercise);
	const dUnit = distanceUnit(exercise.exerciseName, weightUnit);
	const all = rollupByDate(exercise.data, mode);
	const inRange = rollupByDate(filterByRange(exercise.data, rangeDays), mode);
	const series = (inRange.length ? inRange : all).map((s) =>
		shown(score(s, mode), mode, toDisplay, dUnit),
	);
	const stale = inRange.length === 0;
	return {
		name: exercise.exerciseName,
		mode,
		bodyweight: mode === "bw",
		unit: unitFor(mode, weightUnit, dUnit),
		lastDate: all[all.length - 1].sessionDate,
		stale,
		max: Math.max(...series),
		change: stale
			? null
			: Math.round((series[series.length - 1] - series[0]) * 10) / 10,
		repsGained: stale ? 0 : repsGained(inRange, mode),
		series,
	};
}

function sparkPoints(series) {
	const lo = Math.min(...series);
	const span = Math.max(...series) - lo || 1;
	const step = series.length > 1 ? 100 / (series.length - 1) : 0;
	return series
		.map(
			(v, i) =>
				`${Math.round(i * step)},${Math.round(28 - ((v - lo) / span) * 24)}`,
		)
		.join(" ");
}

function formatChange(change, mode) {
	const n = mode === "time" ? clock(Math.abs(change)) : Math.abs(change);
	if (change > 0) return `+${n}`;
	if (change < 0) return `-${n}`;
	return "0";
}

/** "+5 reps" */
const repsLabel = (n) =>
	`${n > 0 ? "+" : ""}${n} rep${Math.abs(n) === 1 ? "" : "s"}`;

function LiftRow({ lift, rangeLabel, onOpen }) {
	const gained = lift.change || lift.repsGained;
	const up = gained > 0;
	const down = gained < 0;
	return (
		<button
			type="button"
			aria-label={lift.name}
			className={"lift-row" + (lift.stale ? " lift-row-stale" : "")}
			onClick={() => onOpen(lift.name)}
		>
			<span className="lift-row-text">
				<span className="lift-row-name">{lift.name}</span>
				<span className="lift-row-sub">
					{lift.bodyweight
						? `${lift.max} reps · BW`
						: amount(lift.max, lift.unit, lift.mode)}{" "}
					· {lastTrainedLabel(lift.lastDate)}
				</span>
			</span>
			<svg
				className="lift-row-spark"
				viewBox="0 0 100 30"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				<polyline
					points={sparkPoints(lift.series)}
					fill="none"
					stroke={up ? "var(--success)" : "var(--text-subtle)"}
					strokeWidth="2"
					vectorEffect="non-scaling-stroke"
				/>
			</svg>
			<span
				className={
					"ios-badge" +
					(up ? "" : down ? " ios-badge--down" : " ios-badge--flat")
				}
				title={lift.stale ? `Not trained in ${rangeLabel}` : undefined}
			>
				{lift.stale
					? "–"
					: lift.repsGained
						? repsLabel(lift.repsGained)
						: formatChange(lift.change, lift.mode)}
			</span>
		</button>
	);
}

// One session's row: "185 lbs · 5/5/5", "BW · 8/8", "3 mi · 27:44" or
// "1:15 +25 lbs · 2 sets".
function sessionLabel(s, mode, weightUnit, dUnit, toDisplay) {
	if (mode === "bw") return `BW · ${s.repScheme}`;
	if (mode === "distance") {
		const d = `${fromMeters(s.distanceMeters, dUnit)} ${dUnit}`;
		return s.durationSeconds == null ? d : `${d} · ${clock(s.durationSeconds)}`;
	}
	if (mode === "time") {
		const added = Number(s.addedWeightLbs) || 0;
		const weight = added > 0 ? ` +${toDisplay(added)} ${weightUnit}` : "";
		const sets = `${s.setCount} set${s.setCount === 1 ? "" : "s"}`;
		return `${clock(s.durationSeconds)}${weight} · ${sets}`;
	}
	return `${toDisplay(Number(s.maxWeightLbs))} ${weightUnit} · ${s.repScheme}`;
}

// Big number, chart, range and the lift's sessions.
function LiftDetail({
	exercise,
	rangeKey,
	onRange,
	unit: weightUnit,
	toDisplay,
	onBack,
}) {
	const mode = modeOf(exercise);
	const dUnit = distanceUnit(exercise.exerciseName, weightUnit);
	// What a score is counted in: reps for a bodyweight exercise, sec for a hold.
	const unit = unitFor(mode, weightUnit, dUnit);
	const rangeDays = rangeDaysFor(rangeKey);
	const filteredSessions = useMemo(
		() => filterByRange(exercise.data, rangeDays),
		[exercise, rangeDays],
	);

	const stats = useMemo(
		() =>
			filteredSessions.length
				? computeStats(filteredSessions, toDisplay, mode, dUnit)
				: null,
		[filteredSessions, toDisplay, mode, dUnit],
	);

	const sortedSessions = [...filteredSessions].sort((a, b) =>
		b.sessionDate.localeCompare(a.sessionDate),
	);

	return (
		<div className="strength-detail">
			<PageHeader
				title={exercise.exerciseName}
				titleClassName="strength-detail-title"
				back={{ label: "Back to Progress", onClick: onBack }}
			/>

			{stats ? (
				<div className="strength-hero">
					<div className="strength-hero-value" data-testid="stat-current-max">
						{mode === "time" ? (
							clock(stats.currentMax)
						) : (
							<>
								{stats.currentMax} <small>{unit}</small>
							</>
						)}
					</div>
					<div
						className={
							"strength-hero-change" +
							((stats.improvement || stats.repsGained) > 0
								? " strength-hero-up"
								: "")
						}
						data-testid="stat-improvement"
					>
						{stats.improvement === 0 && stats.repsGained === 0 ? (
							<>
								No change <span className="muted">{RANGE_IN[rangeKey]}</span>
							</>
						) : (
							<>
								{stats.repsGained
									? repsLabel(stats.repsGained)
									: mode === "time"
										? formatChange(stats.improvement, mode)
										: `${stats.improvement > 0 ? "+" : ""}${stats.improvement} ${unit}`}{" "}
								<span className="muted">{RANGE_WORDS[rangeKey]}</span>
							</>
						)}
					</div>
				</div>
			) : (
				<div className="strength-no-data">
					<p>No sessions in selected range.</p>
					<p className="strength-empty-hint">
						Try a longer range like 6M or All.
					</p>
				</div>
			)}

			{filteredSessions.length > 0 && (
				<div className="strength-chart" data-no-page-swipe>
					<StrengthChart
						sessions={filteredSessions}
						prScore={stats?.prScore}
						unit={unit}
						toDisplay={toDisplay}
						mode={mode}
						dUnit={dUnit}
					/>
				</div>
			)}

			<SegmentedControl
				label="Time range"
				className="strength-range"
				options={RANGE_OPTIONS.map((r) => ({ value: r.key, label: r.label }))}
				value={rangeKey}
				onChange={onRange}
			/>

			{stats && (
				<ListGroup className="strength-facts">
					<ListRow
						label="Personal Record"
						value={`${amount(stats.currentMax, unit, mode)} · ${formatDate(stats.prDate)}`}
					/>
					{stats.oneRepMax > 0 && (
						<ListRow
							label="Estimated 1-Rep Max"
							value={`${stats.oneRepMax} ${unit}`}
						/>
					)}
					<div data-testid="stat-sessions">
						<ListRow label="Sessions" value={stats.sessions} />
					</div>
					<div data-testid="stat-last-trained">
						<ListRow
							label="Last Trained"
							value={
								stats.lastTrained.charAt(0).toUpperCase() +
								stats.lastTrained.slice(1)
							}
						/>
					</div>
				</ListGroup>
			)}

			{sortedSessions.length > 0 && (
				<ListGroup
					header={
						<>
							<span>Sessions</span>
							<span>{sortedSessions.length}</span>
						</>
					}
				>
					<div data-testid="session-history-table">
						{sortedSessions.map((s) => {
							const isPR =
								stats &&
								score(s, mode) === stats.prScore &&
								s.sessionDate === stats.prDate;
							return (
								<div
									key={`${s.sessionDate}-${s.maxWeightLbs}`}
									className={"ios-row" + (isPR ? " strength-pr-row" : "")}
								>
									<span className="ios-row-text">
										<span className="ios-row-label">
											{formatDate(s.sessionDate)}
											{isPR && <span className="strength-pr-tag">PR</span>}
										</span>
									</span>
									<span className="ios-row-value">
										{sessionLabel(s, mode, weightUnit, dUnit, toDisplay)}
									</span>
								</div>
							);
						})}
					</div>
				</ListGroup>
			)}
		</div>
	);
}

// ── page ──────────────────────────────────────────────────────────────────────

// `above` goes between the title and the lift list (the Achievements card).
export default function Strength({ above = null }) {
	// Cached, so reopening the page shows the last data while it refreshes.
	const { data: progressData, loading, error } = useFetch("/progress/strength");
	const [openName, setOpenName] = useState(null);
	const [rangeKey, setRangeKey] = useState("3M");
	const [sortKey, setSortKey] = useState("recent");
	const [savedChosen, setSavedChosen] = useState(() => loadChosen(STORAGE_KEY));
	const [choosing, setChoosing] = useState(false);
	const { unit, toDisplay } = useWeightUnit();

	const rangeDays = rangeDaysFor(rangeKey);

	const lifts = useMemo(
		() =>
			progressData
				.filter((e) => e.data.length > 0)
				.map((e) => summarize(e, rangeDays, toDisplay, unit)),
		[progressData, rangeDays, toDisplay, unit],
	);

	const chosenNames = useMemo(() => {
		if (!savedChosen) return lifts.map((l) => l.name);
		const saved = new Set(savedChosen);
		return lifts.filter((l) => saved.has(l.name)).map((l) => l.name);
	}, [lifts, savedChosen]);

	const cards = useMemo(() => {
		const chosen = new Set(chosenNames);
		return sortLifts(
			lifts.filter((l) => chosen.has(l.name)),
			sortKey,
		);
	}, [lifts, chosenNames, sortKey]);

	// Opening or leaving a lift starts at the top, like pushing a screen.
	function openLift(name) {
		navTransition(name ? "push" : "pop", () => {
			setOpenName(name);
			window.scrollTo(0, 0);
		});
	}

	const opened = useMemo(
		() => progressData.find((e) => e.exerciseName === openName) ?? null,
		[progressData, openName],
	);

	if (loading)
		return <div className="loading-state">Loading strength data…</div>;
	if (error) return <div className="error-state">Error: {error}</div>;

	if (opened) {
		return (
			<div className="page strength-page">
				<LiftDetail
					exercise={opened}
					rangeKey={rangeKey}
					onRange={setRangeKey}
					unit={unit}
					toDisplay={toDisplay}
					onBack={() => openLift(null)}
				/>
			</div>
		);
	}

	if (!lifts.length) {
		return (
			<div className="page strength-page">
				<PageHeader title="Progress" />
				<div className="strength-empty">
					<p>No strength data logged yet.</p>
					<p className="strength-empty-hint">
						Log a workout from the Today page to start tracking your lifts.
					</p>
				</div>
			</div>
		);
	}

	const saveChoice = (names) => {
		// With nothing hidden, lifts logged later show too.
		const all = names.length === lifts.length;
		if (all) remove(STORAGE_KEY);
		else saveChosen(STORAGE_KEY, names);
		setSavedChosen(all ? null : names);
		setChoosing(false);
	};

	return (
		<div className="page strength-page">
			<PageHeader
				title="Progress"
				subtitle={
					<>
						Best set per session ·{" "}
						<PullDownMenu
							label="Range"
							buttonLabel={RANGE_WORDS[rangeKey]}
							sections={[
								{
									options: RANGE_OPTIONS.map((r) => ({
										value: r.key,
										label: RANGE_MENU_LABELS[r.key],
									})),
									value: rangeKey,
									onChange: setRangeKey,
								},
							]}
						/>
					</>
				}
				trailing={
					<button
						type="button"
						aria-label="Choose Lifts"
						onClick={() => setChoosing(true)}
					>
						<ListFilter size={22} aria-hidden="true" />
					</button>
				}
			/>

			{above}

			{cards.length === 0 ? (
				<div className="strength-empty">
					<p>No lifts chosen.</p>
					<p className="strength-empty-hint">
						Tap the filter button to pick the exercises to track here.
					</p>
				</div>
			) : (
				<ListGroup
					header={
						<>
							<span>Lifts</span>
							<PullDownMenu
								label="Sort by"
								buttonLabel={SORTS.find((o) => o.key === sortKey).label}
								sections={[
									{
										options: SORTS.map((o) => ({
											value: o.key,
											label: o.label,
										})),
										value: sortKey,
										onChange: setSortKey,
									},
								]}
							/>
						</>
					}
					footer={
						cards.length < lifts.length &&
						`${cards.length} of ${lifts.length} lifts shown`
					}
				>
					<div className="lift-list" data-testid="lift-grid">
						{cards.map((lift) => (
							<LiftRow
								key={lift.name}
								lift={lift}
								rangeLabel={rangeKey}
								onOpen={openLift}
							/>
						))}
					</div>
				</ListGroup>
			)}

			{choosing && (
				<ChooseLiftsModal
					lifts={lifts.map((l) => ({
						...l,
						note: lastTrainedLabel(l.lastDate),
						detail: l.bodyweight
							? `${l.max} reps`
							: amount(l.max, l.unit, l.mode),
					}))}
					chosen={chosenNames}
					defaults={lifts.map((l) => l.name)}
					defaultsLabel="Show All"
					recentLabel={
						rangeKey === "ALL"
							? "All Lifts"
							: `Trained in the ${RANGE_WORDS[rangeKey]}`
					}
					rangeChipLabel={rangeKey === "ALL" ? null : `Trained in ${rangeKey}`}
					onSave={saveChoice}
					onClose={() => setChoosing(false)}
				/>
			)}
		</div>
	);
}
