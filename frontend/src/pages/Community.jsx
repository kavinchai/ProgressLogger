import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { SlidersHorizontal, X } from "lucide-react";
import useAuthStore from "../store/authStore";
import useWeightUnit from "../hooks/useWeightUnit";
import useFriends from "../hooks/useFriends";
import api from "../api";
import { errorMessage, OFFLINE_LOAD } from "../utils/errors";
import featuredConfig from "../config/featuredExercises.json";
import SharedCalendar from "./SharedCalendar";
import { PageHeader, SegmentedControl } from "../components/ios/Ios";
import Avatar from "../components/Avatar";
import ChooseLiftsModal from "../components/ChooseLiftsModal";
import NotificationsBell from "../components/friends/NotificationsBell";
import NotificationsSheet from "../components/friends/NotificationsSheet";
import AddFriendSheet from "../components/friends/AddFriendSheet";
import FriendsView from "../components/friends/FriendsView";
import FriendSheet from "../components/friends/FriendSheet";
import FriendsPrompt from "../components/friends/FriendsPrompt";
import { loadChosen, saveChosen } from "../utils/chosenLifts";
import { clock, distanceUnit, fromMeters } from "../utils/activity";
import "./Community.css";
import "../components/friends/Friends.css";
import { readString, writeString } from "../utils/storage";

const FEATURED_NAMES = featuredConfig.strength ?? [];
const FEATURED = FEATURED_NAMES.map((n) => n.toLowerCase());
const CHOSEN_KEY = "community.chosenLifts";
const NOTICE_KEY = "community.friendsOnlyNotice";
const NEW_BESTS = 5;

function formatDate(iso) {
	if (!iso) return "—";
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(y, m - 1, d).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
	});
}

const featuredIndex = (name) => {
	const i = FEATURED.indexOf(name.toLowerCase());
	return i === -1 ? FEATURED.length : i;
};

const isChosen = (chosen, name) => chosen.has(name.toLowerCase());

/** Chosen lifts that have a board this period, featured ones first. */
function liftChoices(boards, chosen) {
	return boards
		.filter((b) => isChosen(chosen, b.exerciseName))
		.sort(
			(a, b) => featuredIndex(a.exerciseName) - featuredIndex(b.exerciseName),
		)
		.map((b) => b.exerciseName);
}

/** Most recent date a top-ten best on this board was set. */
const latestDate = (board) =>
	board.entries.reduce(
		(max, e) => (e.achievedDate > max ? e.achievedDate : max),
		"",
	);

/** "You #3" when the viewer is ranked on this lift. */
function rankLabel(standings, name) {
	const mine = standings.find((s) => s.exerciseName === name);
	return mine ? `You #${mine.rank}` : "";
}

/** Why the board is empty when there are boards but none to show. */
function noChoiceMessage(chosen) {
	if (chosen.size === 0)
		return "No lifts chosen. Tap Edit lifts to pick the exercises to compare.";
	return "None of your chosen lifts have been logged this period. Try All time or Edit lifts.";
}

// ── Small controls ──────────────────────────────────────────────────────────

const VIEW_OPTIONS = [
	{ value: "calendar", label: "Calendar" },
	{ value: "leaderboard", label: "Leaderboard" },
	{ value: "friends", label: "Friends" },
];
const PERIOD_OPTIONS = [
	{ value: "month", label: "This Month" },
	{ value: "all", label: "All Time" },
];

function Rank({ n }) {
	return <span className={`lb-rank${n <= 3 ? ` lb-rank-${n}` : ""}`}>{n}</span>;
}

function Move({ change }) {
	// An empty slot keeps the sets lined up on rows that didn't move.
	if (!change) return <span className="lb-move" aria-hidden="true" />;
	const up = change > 0;
	return (
		<span
			className={`lb-move ${up ? "up" : "down"}`}
			aria-label={`${up ? "Up" : "Down"} ${Math.abs(change)}`}
		>
			{up ? "▲" : "▼"} {Math.abs(change)}
		</span>
	);
}

// ── Board ───────────────────────────────────────────────────────────────────

const BOARD_KINDS = [
	{ value: "lifts", label: "Lifts" },
	{ value: "runs", label: "Runs" },
	{ value: "holds", label: "Holds" },
];

const RUNS_FOOTNOTE =
	"A best time can come from any longer run, at its pace. This week's distance resets Monday.";
const HOLDS_FOOTNOTE =
	"Longest single hold wins. Added weight is shown but doesn't change the order.";

const FOOTNOTE =
	"Heaviest set wins, then reps. Arrows show the change since last week.";

function YouTag() {
	return <span className="lb-you">You</span>;
}

/** Lift chips, each with your rank on it; the sliders button opens Choose lifts. */
function LiftChips({ choices, ranks, value, onChange, onChoose }) {
	const ref = useRef(null);

	// Keep the picked chip in view.
	useEffect(() => {
		const row = ref.current;
		const chip = row?.querySelector('[aria-pressed="true"]');
		if (!chip || !row.scrollTo) return;
		const left = chip.offsetLeft - 16;
		const right = chip.offsetLeft + chip.offsetWidth + 16 - row.clientWidth;
		if (row.scrollLeft > left) row.scrollTo({ left, behavior: "smooth" });
		else if (row.scrollLeft < right)
			row.scrollTo({ left: right, behavior: "smooth" });
	}, [value]);

	if (!choices.length && !onChoose) return null;
	return (
		<div className="lb-chips" role="group" aria-label="Lift" ref={ref}>
			{onChoose && (
				<button
					type="button"
					className="lb-chip lb-chip-edit"
					aria-label="Edit Lifts"
					onClick={onChoose}
				>
					<SlidersHorizontal size={18} aria-hidden="true" />
				</button>
			)}
			{choices.map((name) => (
				<button
					key={name}
					type="button"
					className={"lb-chip" + (name === value ? " on" : "")}
					aria-pressed={name === value}
					onClick={() => onChange(name)}
				>
					{name}
					{ranks[name] && (
						<>
							{" "}
							<small className="lb-chip-rank">#{ranks[name]}</small>
						</>
					)}
				</button>
			))}
		</div>
	);
}

function BoardRow({ entry, mine, bar, gap, setLabel, bodyweight }) {
	return (
		<li className={"lb-row" + (mine ? " lb-row-me" : "")}>
			<span className="lb-row-rank">
				<Rank n={entry.rank} />
			</span>
			<Avatar username={entry.username} />
			<span className="lb-row-who">
				<span className="lb-row-name">
					<span className="lb-name">{entry.username}</span>
					{mine && <YouTag />}
				</span>
				<span className="lb-bar lb-bar--row" aria-hidden="true">
					<i style={{ width: `${bar}%` }} />
				</span>
				{gap && <span className="lb-row-gap-to">{gap}</span>}
			</span>
			<span className="lb-row-set">
				{setLabel(entry.bestWeight, entry.bestReps, bodyweight)}
			</span>
			<Move change={entry.change} />
		</li>
	);
}

/** Everyone ranked, plus your own row when you're below the top ten. */
function BoardList({ board, me, myStanding, gap, setLabel }) {
	const showMine = myStanding && myStanding.rank > board.entries.length;
	// A bodyweight board (pull-ups) ranks by reps, so its bars compare reps.
	const score = (e) =>
		Number(board.bodyweight ? e.bestReps : e.bestWeight) || 0;
	const top = score(board.entries[0] ?? {}) || 1;
	const bar = (e) => Math.round((score(e) / top) * 100);
	const row = (e) => {
		const mine = e.username === me;
		return (
			<BoardRow
				key={e.username}
				entry={e}
				mine={mine}
				bar={bar(e)}
				gap={mine && myStanding ? gap(myStanding) : null}
				setLabel={setLabel}
				bodyweight={board.bodyweight}
			/>
		);
	};
	return (
		<ol className="lb-list" aria-label={`${board.exerciseName} leaderboard`}>
			{board.entries.map(row)}
			{showMine && (
				<>
					<li className="lb-row-gap" aria-hidden="true">
						· · ·
					</li>
					{row({
						rank: myStanding.rank,
						username: me,
						bestWeight: myStanding.bestWeight,
						bestReps: myStanding.bestReps,
						change: myStanding.change,
					})}
				</>
			)}
		</ol>
	);
}

function BoardCard({
	boards,
	choices,
	lift,
	onLift,
	period,
	onPeriod,
	me,
	standings,
	gap,
	setLabel,
	onChoose,
	emptyChoice,
}) {
	const current = boards.find((b) => b.exerciseName === lift);
	const myStanding = standings.find(
		(s) => s.exerciseName === current?.exerciseName,
	);
	const count = current?.participantCount ?? 0;
	const ranks = Object.fromEntries(
		standings.map((s) => [s.exerciseName, s.rank]),
	);

	return (
		<section className="lb-board" aria-label="Leaderboard">
			<LiftChips
				choices={choices}
				ranks={ranks}
				value={current?.exerciseName}
				onChange={onLift}
				onChoose={onChoose}
			/>
			<div className="lb-board-card">
				<div className="lb-board-head">
					<span className="lb-board-count">
						{current
							? `${count} ${count === 1 ? "lifter" : "lifters"} · best set`
							: "Best set"}
					</span>
					<SegmentedControl
						label="Period"
						options={PERIOD_OPTIONS}
						value={period}
						onChange={onPeriod}
						className="lb-period"
					/>
				</div>
				{current ? (
					<div
						className="lb-board-body"
						key={`${current.exerciseName}-${period}`}
					>
						<BoardList
							board={current}
							me={me}
							myStanding={myStanding}
							gap={gap}
							setLabel={setLabel}
						/>
					</div>
				) : (
					<p className="lb-empty">
						{boards.length
							? emptyChoice
							: period === "month"
								? "No lifts logged this month yet. Try All time."
								: "No lifts logged yet."}
					</p>
				)}
			</div>
			{current && <p className="lb-foot">{FOOTNOTE}</p>}
		</section>
	);
}

/** Runs or holds boards: a chip per board, then everyone's best on it. */
function ActivityBoardCard({
	label,
	boards,
	me,
	period,
	onPeriod,
	format,
	countLabel,
	emptyText,
	foot,
}) {
	const [picked, setPicked] = useState(null);
	const current = boards.find((b) => b.name === picked) ?? boards[0];
	return (
		<section className="lb-board" aria-label="Leaderboard">
			{boards.length > 1 && (
				<div className="lb-chips" role="group" aria-label={label}>
					{boards.map((b) => (
						<button
							key={b.name}
							type="button"
							aria-pressed={b === current}
							className={"lb-chip" + (b === current ? " on" : "")}
							onClick={() => setPicked(b.name)}
						>
							{b.name}
						</button>
					))}
				</div>
			)}
			<div className="lb-board-card">
				<div className="lb-board-head lb-board-head--steady">
					<span className="lb-board-count">
						{current ? countLabel(current) : ""}
					</span>
					{/* This week's distance is always this week. */}
					{!current?.week && (
						<SegmentedControl
							label="Period"
							options={PERIOD_OPTIONS}
							value={period}
							onChange={onPeriod}
							className="lb-period"
						/>
					)}
				</div>
				{current ? (
					<ol className="lb-list" aria-label={`${current.name} leaderboard`}>
						{current.entries.map((e) => (
							<li
								key={e.username}
								className={"lb-row" + (e.username === me ? " lb-row-me" : "")}
							>
								<span className="lb-row-rank">
									<Rank n={e.rank} />
								</span>
								<Avatar username={e.username} />
								<span className="lb-row-who">
									<span className="lb-row-name">
										<span className="lb-name">{e.username}</span>
										{e.username === me && <YouTag />}
									</span>
								</span>
								<span className="lb-row-set">{format(e, current)}</span>
							</li>
						))}
					</ol>
				) : (
					<p className="lb-empty">{emptyText}</p>
				)}
			</div>
			{current && <p className="lb-foot">{foot}</p>}
		</section>
	);
}

// ── Signed-in extras ────────────────────────────────────────────────────────

function gapText(s, unit, toDisplay) {
	if (!s.ahead) return "You're #1";
	const target = `${s.ahead.username} (#${s.rank - 1})`;
	const diff = Number(s.ahead.bestWeight) - Number(s.bestWeight);
	if (diff > 0 && !s.bodyweight)
		return `${toDisplay(diff).toLocaleString()} ${unit} to pass ${target}`;
	const reps = s.ahead.bestReps - s.bestReps + 1;
	return `${reps} rep${reps === 1 ? "" : "s"} to pass ${target}`;
}

/** Why you're not on the boards, or nothing when you are. */
function StandingNotice({ me, chosen }) {
	let text = null;
	if (!me.sharing) {
		text = (
			<>
				Turn on <b>Show My Lifts to Friends</b> in{" "}
				<Link to="/settings">Settings</Link> to see where you rank.
			</>
		);
	} else if (!me.standings.length) {
		text = "Log a lift this period to get on the boards.";
	} else if (!me.standings.some((s) => isChosen(chosen, s.exerciseName))) {
		text = "You're not ranked on any of your chosen lifts this period.";
	}
	return text && <div className="lb-notice">{text}</div>;
}

/** The newest top-ten bests across every board, most recent first. */
function NewBests({ boards, me, period, setLabel }) {
	const items = boards
		.flatMap((b) =>
			b.entries.map((e) => ({
				...e,
				lift: b.exerciseName,
				bodyweight: b.bodyweight,
			})),
		)
		.filter((e) => e.achievedDate)
		.sort((a, b) => b.achievedDate.localeCompare(a.achievedDate))
		.slice(0, NEW_BESTS);
	if (!items.length) return null;
	return (
		<section className="lb-section" aria-labelledby="lb-new-bests">
			<h2 id="lb-new-bests" className="lb-section-title">
				{period === "month" ? "New Bests" : "Latest Bests"}
			</h2>
			<ol className="lb-feed">
				{items.map((e) => (
					<li key={`${e.lift}-${e.username}`}>
						<Avatar username={e.username} className="lb-feed-av" />
						<span className="lb-feed-main">
							<span>
								<b>{e.username === me ? "You" : e.username}</b> hit{" "}
								{setLabel(e.bestWeight, e.bestReps, e.bodyweight)}
							</span>
							<span className="lb-feed-sub">
								{e.lift} · #{e.rank}
							</span>
						</span>
						<span className="lb-feed-date">{formatDate(e.achievedDate)}</span>
					</li>
				))}
			</ol>
		</section>
	);
}

function MostActive({ users, activity, me }) {
	const total = activity.reduce((n, p) => n + p.sessionCount, 0);
	const peak = Math.max(1, ...activity.map((p) => p.sessionCount));
	const busiest = activity.find((p) => p.sessionCount === peak);
	const mine = users.find((u) => u.username === me);
	const top = users[0]?.sessionCount || 1;
	return (
		<section className="lb-section" aria-labelledby="lb-most-active">
			<h2 id="lb-most-active" className="lb-section-title">
				Most Active
			</h2>
			<div className={"lb-tiles" + (mine ? "" : " lb-tiles--one")}>
				<div className="lb-tile">
					<span className="lb-tile-label">Community Sessions</span>
					<span className="lb-tile-value">{total}</span>
					<span className="lb-spark" aria-hidden="true">
						{activity.map((p) => (
							<i
								key={p.date}
								className={p === busiest ? "peak" : undefined}
								style={{
									height: `${Math.max(8, (p.sessionCount / peak) * 100)}%`,
								}}
							/>
						))}
					</span>
					<span className="lb-tile-sub">
						Last 30 days
						{busiest ? ` · busiest ${formatDate(busiest.date)}` : ""}
					</span>
				</div>
				{mine && (
					<div className="lb-tile">
						<span className="lb-tile-label">You</span>
						<span className="lb-tile-value">
							{mine.sessionCount}{" "}
							<small>{mine.sessionCount === 1 ? "session" : "sessions"}</small>
						</span>
						<span className="lb-tile-accent">#{mine.rank} most active</span>
					</div>
				)}
			</div>
			{users.length ? (
				<ol className="lb-active-list">
					{users.map((u) => (
						<li
							key={u.username}
							className={u.username === me ? "me" : undefined}
						>
							<Avatar username={u.username} />
							<span className="lb-active-main">
								<span className="lb-row-name">
									<span className="lb-name">{u.username}</span>
									{u.username === me && <YouTag />}
								</span>
								<span className="lb-bar lb-bar--thin" aria-hidden="true">
									<i style={{ width: `${(u.sessionCount / top) * 100}%` }} />
								</span>
							</span>
							<span className="lb-active-count">{u.sessionCount} sessions</span>
						</li>
					))}
				</ol>
			) : (
				<p className="lb-empty">No sessions yet.</p>
			)}
		</section>
	);
}

// ── Signed-out extras ───────────────────────────────────────────────────────

const STEPS = [
	["Log your workouts", "Sets, reps and weight, plus meals, weight and steps."],
	["Watch your lifts climb", "Progress charts every lift and your bests."],
	[
		"Add friends",
		"Compare lifts and see when they train. Only friends you accept see yours.",
	],
];

function Steps() {
	return (
		<section className="lb-card">
			<h2 className="lb-card-title lb-steps-title">How It Works</h2>
			<ol className="lb-steps">
				{STEPS.map(([title, text], i) => (
					<li key={title}>
						<b aria-hidden="true">{i + 1}</b>
						<div>
							<strong>{title}</strong>
							<span className="lb-muted">{text}</span>
						</div>
					</li>
				))}
			</ol>
		</section>
	);
}

// ── Page ────────────────────────────────────────────────────────────────────

function useLeaderboard(period, friendsKey) {
	const [state, setState] = useState({ data: null, error: null });

	useEffect(() => {
		let cancelled = false;
		api
			.get("/leaderboard", { params: { period } })
			.then((res) => !cancelled && setState({ data: res.data, error: null }))
			.catch(
				(err) =>
					!cancelled &&
					setState({
						data: null,
						error: errorMessage(
							err,
							"Could not load leaderboard.",
							OFFLINE_LOAD,
						),
					}),
			);
		return () => {
			cancelled = true;
		};
		// Reload when friends change: the boards are friends-only.
	}, [period, friendsKey]);

	return state;
}

/** Loading / error / nothing-shared message, or null when the boards can show. */
function statusMessage(data, error) {
	if (error) return <p className="lb-empty">{error}</p>;
	if (!data) return <p className="lb-loading">Loading leaderboard…</p>;
	if (data.totalUsers > 0) return null;
	return (
		<p className="lb-empty">
			Nothing to show yet. Keep <b>Show My Lifts to Friends</b> on in{" "}
			<Link to="/settings">Settings</Link> to get on the board.
		</p>
	);
}

/** Signed out: what the app does and how to start. No one's data shows. */
function PublicCommunity() {
	return (
		<div className="page lb-page lb-public">
			<header className="lb-topbar">
				<span className="lb-brand">Progress Logger</span>
				<span className="lb-spacer" />
				<Link to="/login" className="btn btn-ghost">
					Sign In
				</Link>
				<Link to="/login?mode=signup" className="btn btn-primary">
					Create Free Account
				</Link>
			</header>
			<div className="lb-wrap">
				<section className="lb-hero">
					<h1 className="lb-title">Log lifts. Beat your friends.</h1>
					<p className="lb-muted">
						Track workouts, meals, weight and steps, then compare lifts with
						friends you add.
					</p>
				</section>
				<Steps />
			</div>
			{/* Phones: pinned to the bottom, in thumb reach (the top bar's
			    buttons show on wider screens instead). */}
			<section className="lb-get-started" aria-label="Get Started">
				<Link to="/login?mode=signup" className="btn btn-primary">
					Create Free Account
				</Link>
				<p>
					I already have an account · <Link to="/login">Sign In</Link>
				</p>
			</section>
		</div>
	);
}

/** Lifts shown on the board: the featured lifts until you save your own choice. */
function useChosenLifts(boards) {
	const [saved, setSaved] = useState(() => loadChosen(CHOSEN_KEY));
	const chosenNames = saved || FEATURED_NAMES;
	const chosen = new Set(chosenNames.map((n) => n.toLowerCase()));

	// Lifts with no board this period aren't in the dialog; keep them chosen.
	const saveChoice = (names) => {
		const onBoards = new Set(boards.map((b) => b.exerciseName.toLowerCase()));
		const next = [
			...names,
			...chosenNames.filter((n) => !onBoards.has(n.toLowerCase())),
		];
		saveChosen(CHOSEN_KEY, next);
		setSaved(next);
	};

	return { chosen, choices: liftChoices(boards, chosen), saveChoice };
}

/** Shown once after Community became friends-only. */
function FriendsOnlyNotice() {
	const [shown, setShown] = useState(() => !readString(NOTICE_KEY));
	if (!shown) return null;
	return (
		<div className="fr-notice">
			<span>
				<b>Community is friends-only now</b>
				Only friends you add see your lifts, and you see theirs.
			</span>
			<button
				type="button"
				aria-label="Dismiss"
				onClick={() => {
					writeString(NOTICE_KEY, "dismissed");
					setShown(false);
				}}
			>
				<X size={16} aria-hidden="true" />
			</button>
		</div>
	);
}

export default function Community() {
	const authenticated = useAuthStore((s) => s.authenticated);
	return authenticated ? <SignedInCommunity /> : <PublicCommunity />;
}

function SignedInCommunity() {
	const username = useAuthStore((s) => s.username);
	const { unit, toDisplay } = useWeightUnit();
	const friendsData = useFriends();
	const friendsKey = friendsData.friends.map((f) => f.username).join(",");
	const noFriends = friendsData.loaded && friendsData.friends.length === 0;

	const [view, setView] = useState("calendar");
	const [period, setPeriod] = useState("month");
	const [boardKind, setBoardKind] = useState("lifts");
	const [lift, setLift] = useState(null);
	const [choosing, setChoosing] = useState(false);
	// "notifications" | "add" | null, and the friend whose sheet is open.
	const [sheet, setSheet] = useState(null);
	const [friend, setFriend] = useState(null);
	// A tapped notification opens the bell's sheet.
	// Cleared once read, so going back or reloading doesn't open it again.
	const location = useLocation();
	const navigate = useNavigate();
	useEffect(() => {
		if (!location.state?.sheet) return;
		setSheet(location.state.sheet);
		navigate(location.pathname, { replace: true, state: null });
	}, [location.key, location.state, location.pathname, navigate]);
	const { data, error } = useLeaderboard(period, friendsKey);

	// A bodyweight best (pull-ups) is its reps; body weight isn't compared.
	const setLabel = (weight, reps, bodyweight) =>
		bodyweight
			? `${reps} reps`
			: `${toDisplay(Number(weight)).toLocaleString()} ${unit} × ${reps}`;
	const boards = data?.exercises ?? [];
	const me = data?.me;
	const standings = me?.sharing ? me.standings : [];
	const { chosen, choices, saveChoice } = useChosenLifts(boards);
	// A lift picked under another period may have no board now; fall back to the first.
	const selected = choices.includes(lift) ? lift : (choices[0] ?? null);
	const addFriend = () => setSheet("add");

	const board = (
		<BoardCard
			boards={boards}
			choices={choices}
			onChoose={() => setChoosing(true)}
			emptyChoice={noChoiceMessage(chosen)}
			lift={selected}
			onLift={setLift}
			period={period}
			onPeriod={setPeriod}
			me={username}
			standings={standings}
			gap={(s) => gapText(s, unit, toDisplay)}
			setLabel={setLabel}
		/>
	);

	// Runs: best Mile/5K/10K times, then this week's distance (miles or km).
	const dUnit = distanceUnit("Run", unit);
	const week = data?.weekDistance;
	const runBoards = [
		...(data?.runBoards ?? []),
		...(week?.entries?.length
			? [
					{
						...week,
						name: `${dUnit === "km" ? "Km" : "Miles"} This Week`,
						week: true,
					},
				]
			: []),
	];
	const runValue = (e, b) =>
		b.week ? `${fromMeters(e.value, dUnit)} ${dUnit}` : clock(Number(e.value));
	const holdValue = (e) => {
		const added = Number(e.addedWeightLbs) || 0;
		return `${clock(Number(e.value))}${added > 0 ? ` +${toDisplay(added)} ${unit}` : ""}`;
	};
	const kindSwitch = (
		<SegmentedControl
			label="Board"
			options={BOARD_KINDS}
			value={boardKind}
			onChange={setBoardKind}
			className="lb-kind"
		/>
	);
	const activityBoard =
		boardKind === "runs" ? (
			<ActivityBoardCard
				key="runs"
				label="Run board"
				boards={runBoards}
				me={username}
				period={period}
				onPeriod={setPeriod}
				format={runValue}
				countLabel={(b) => {
					const n = b.entries.length;
					return `${n} ${n === 1 ? "runner" : "runners"} · ${b.week ? "this week" : "best time"}`;
				}}
				emptyText="No runs logged yet. Log a run to start the boards."
				foot={RUNS_FOOTNOTE}
			/>
		) : (
			<ActivityBoardCard
				key="holds"
				label="Hold board"
				boards={data?.holdBoards ?? []}
				me={username}
				period={period}
				onPeriod={setPeriod}
				format={holdValue}
				countLabel={(b) => {
					const n = b.entries.length;
					return `${n} ${n === 1 ? "lifter" : "lifters"} · longest hold`;
				}}
				emptyText="A hold gets a board once two or more friends log it."
				foot={HOLDS_FOOTNOTE}
			/>
		);

	const content = statusMessage(data, error);
	const prompt = noFriends && (
		<FriendsPrompt
			title="Add friends to compare lifts"
			text="Your friends' best sets show up here."
			onAddFriend={addFriend}
		/>
	);

	const viewSwitch = (
		<SegmentedControl
			label="View"
			options={VIEW_OPTIONS}
			value={view}
			onChange={setView}
			className="lb-view"
		/>
	);

	return (
		<div className="page lb-page">
			<PageHeader
				title="Community"
				trailing={
					<NotificationsBell
						count={friendsData.badge}
						onClick={() => setSheet("notifications")}
					/>
				}
			/>
			{viewSwitch}
			<FriendsOnlyNotice />
			{view === "calendar" ? (
				<SharedCalendar
					refreshKey={friendsKey}
					noFriends={noFriends}
					onAddFriend={addFriend}
				/>
			) : view === "friends" ? (
				<FriendsView
					friends={friendsData.friends}
					sent={friendsData.sent}
					blocked={friendsData.blocked}
					onAddFriend={addFriend}
					onOpenFriend={setFriend}
				/>
			) : content ? (
				<>
					{content}
					{prompt}
				</>
			) : (
				<>
					{me && <StandingNotice me={me} chosen={chosen} />}
					<div className="lb-grid">
						<div className="lb-main">
							{kindSwitch}
							{boardKind === "lifts" ? board : activityBoard}
							{prompt}
						</div>
						<aside className="lb-side">
							<NewBests
								boards={boards}
								me={username}
								period={period}
								setLabel={setLabel}
							/>
							<MostActive
								users={data.mostActive}
								activity={data.activity}
								me={username}
							/>
						</aside>
					</div>
				</>
			)}
			{sheet === "notifications" && (
				<NotificationsSheet
					incoming={friendsData.incoming}
					activity={friendsData.activity}
					onAddFriend={addFriend}
					onClose={() => setSheet(null)}
				/>
			)}
			{sheet === "add" && <AddFriendSheet onClose={() => setSheet(null)} />}
			{friend && (
				<FriendSheet friend={friend} onClose={() => setFriend(null)} />
			)}
			{choosing && (
				<ChooseLiftsModal
					lifts={boards.map((b) => ({
						name: b.exerciseName,
						lastDate: latestDate(b),
						stale: false,
						note: `${b.participantCount} lifter${b.participantCount === 1 ? "" : "s"}`,
						detail: rankLabel(standings, b.exerciseName),
					}))}
					chosen={choices}
					defaults={liftChoices(boards, new Set(FEATURED))}
					recentLabel="All Lifts"
					onSave={(names) => {
						saveChoice(names);
						setChoosing(false);
					}}
					onClose={() => setChoosing(false)}
				/>
			)}
		</div>
	);
}
