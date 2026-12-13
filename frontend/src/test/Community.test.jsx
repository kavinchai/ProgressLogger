import { describe, expect, it, vi, beforeEach } from "vitest";
import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Community from "../pages/Community";
import { clearFetchCache } from "../hooks/useFetch";
import useAuthStore from "../store/authStore";
import { localDateStr } from "../utils/date";

vi.mock("../pages/Community.css", () => ({}));
vi.mock("../pages/SharedCalendar.css", () => ({}));

vi.mock("recharts", () => ({
	ResponsiveContainer: ({ children }) => <div>{children}</div>,
	BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
	Bar: () => null,
	LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
	Line: () => null,
	XAxis: () => null,
	YAxis: () => null,
	CartesianGrid: () => null,
	Tooltip: () => null,
	Legend: () => null,
}));

const mockApiGet = vi.fn();
// Signed in, you have one friend; every other endpoint answers with mockApiGet.
const FRIENDS = {
	friends: [{ username: "bob", since: "2026-11-01T00:00:00Z" }],
	incoming: [],
	sent: [],
	activity: [],
	blocked: [],
	badge: 0,
};
vi.mock("../api", () => ({
	default: {
		get: (url, ...rest) =>
			url === "/friends"
				? Promise.resolve({ data: FRIENDS })
				: mockApiGet(url, ...rest),
	},
}));

function renderCommunity() {
	return render(
		<MemoryRouter>
			<Community />
		</MemoryRouter>,
	);
}

function entry(rank, username, bestWeight, bestReps, change = null) {
	return {
		rank,
		username,
		bestWeight,
		bestReps,
		achievedDate: "2026-10-20",
		change,
	};
}

const BENCH_ENTRIES = Array.from({ length: 10 }, (_, i) =>
	entry(i + 1, `lifter${i + 1}`, 300 - i * 10, 5),
);

const DATA = {
	totalUsers: 23,
	totalSessions: 412,
	totalSets: 8930,
	prCount: 31,
	exercises: [
		{
			exerciseName: "Squats",
			totalSets: 90,
			participantCount: 2,
			entries: [entry(1, "alice", 405, 2, 1), entry(2, "kavin", 275, 5, -1)],
		},
		{
			exerciseName: "Bench Press",
			totalSets: 60,
			participantCount: 18,
			entries: BENCH_ENTRIES,
		},
		{
			exerciseName: "Zercher Squats",
			totalSets: 4,
			participantCount: 1,
			entries: [entry(1, "bob", 135, 5)],
		},
	],
	mostActive: [
		{ rank: 1, username: "mira", sessionCount: 19, totalSets: 412 },
		{ rank: 2, username: "kavin", sessionCount: 17, totalSets: 388 },
	],
	activity: [
		{ date: "2026-10-28", sessionCount: 2, setCount: 20 },
		{ date: "2026-10-29", sessionCount: 1, setCount: 10 },
	],
	me: null,
};

const ME = {
	sharing: true,
	standings: [
		{
			exerciseName: "Bench Press",
			rank: 12,
			participantCount: 18,
			bestWeight: 185,
			bestReps: 5,
			achievedDate: "2026-10-27",
			change: 1,
			ahead: entry(11, "dana", 195, 5),
		},
		{
			exerciseName: "Squats",
			rank: 2,
			participantCount: 2,
			bestWeight: 275,
			bestReps: 5,
			change: -1,
			ahead: entry(1, "alice", 405, 2),
		},
	],
};

function signIn(username = "kavin") {
	useAuthStore.setState({ authenticated: true, username });
}

beforeEach(() => {
	vi.clearAllMocks();
	clearFetchCache();
	useAuthStore.setState({ authenticated: false, username: null });
	localStorage.clear();
});

// ── Loading / error / empty ──────────────────────────────────────────────────

describe("Community — loading / error / empty states", () => {
	it("shows loading text while fetching", async () => {
		mockApiGet.mockReturnValue(new Promise(() => {}));
		signIn();
		renderCommunity();
		await showLeaderboard();
		expect(screen.getByText(/loading leaderboard/i)).toBeInTheDocument();
	});

	it("shows the API error message", async () => {
		mockApiGet.mockRejectedValue({
			response: { data: { message: "Server error" } },
		});
		signIn();
		renderCommunity();
		await showLeaderboard();
		expect(await screen.findByText(/server error/i)).toBeInTheDocument();
	});

	it("shows a generic error when the rejection has no message", async () => {
		mockApiGet.mockRejectedValue(new Error("network"));
		signIn();
		renderCommunity();
		await showLeaderboard();
		expect(await screen.findByText(/could not load/i)).toBeInTheDocument();
	});

	it("says there's nothing to show when no one shares", async () => {
		mockApiGet.mockResolvedValue({ data: { ...DATA, totalUsers: 0 } });
		signIn();
		renderCommunity();
		await showLeaderboard();
		expect(await screen.findByText(/nothing to show yet/i)).toBeInTheDocument();
	});

	it("says nothing was logged this month when there are sharers but no boards", async () => {
		mockApiGet.mockResolvedValue({ data: { ...DATA, exercises: [] } });
		signIn();
		renderCommunity();
		await showLeaderboard();
		expect(
			await screen.findByText(/no lifts logged this month/i),
		).toBeInTheDocument();
	});
});

// ── Fetching and period ──────────────────────────────────────────────────────

describe("Community — period", () => {
	it("loads this month's boards by default", async () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		await waitFor(() =>
			expect(mockApiGet).toHaveBeenCalledWith("/leaderboard", {
				params: { period: "month" },
			}),
		);
		expect(await periodButton("This Month")).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("switching to All time refetches with period=all", async () => {
		const user = userEvent.setup();
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		await choosePeriod(user, "All Time");
		await waitFor(() =>
			expect(mockApiGet).toHaveBeenCalledWith("/leaderboard", {
				params: { period: "all" },
			}),
		);
		expect(await periodButton("All Time")).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});
});

// ── Board ────────────────────────────────────────────────────────────────────

describe("Community — lift board", () => {
	it("shows featured lifts as choices, in featured order, and opens on the first", async () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		await boardLoaded();
		expect(await liftChips()).toEqual(["Bench Press", "Squats"]);
		expect(screen.getByRole("button", { name: "Bench Press" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("lists the ranked lifters with their best set", async () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		const board = await boardLoaded();
		expect(within(board).getByText("lifter1")).toBeInTheDocument();
		expect(within(board).getByText("300 lbs × 5")).toBeInTheDocument();
		expect(within(board).getAllByRole("listitem")).toHaveLength(10);
	});

	it("choosing another lift shows its board with week movement", async () => {
		const user = userEvent.setup();
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		await pickLift(user, "Squats");
		const board = screen.getByRole("list", { name: "Squats leaderboard" });
		expect(within(board).getByText("405 lbs × 2")).toBeInTheDocument();
		expect(within(board).getByLabelText("Up 1")).toBeInTheDocument();
		expect(within(board).getByLabelText("Down 1")).toBeInTheDocument();
	});

	it("shows Most active by sessions", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		expect(await screen.findByText("Most Active")).toBeInTheDocument();
		expect(screen.getByText("19 sessions")).toBeInTheDocument();
	});
	it("drops a lift that has no board after switching period", async () => {
		const user = userEvent.setup();
		signIn();
		localStorage.setItem(
			"community.chosenLifts",
			JSON.stringify(["Bench Press", "Squats", "Overhead Press"]),
		);
		const allTime = {
			...DATA,
			me: ME,
			exercises: [
				...DATA.exercises,
				{
					exerciseName: "Overhead Press",
					totalSets: 3,
					participantCount: 1,
					entries: [entry(1, "kavin", 135, 5)],
				},
			],
		};
		mockApiGet.mockImplementation((url, { params } = {}) =>
			Promise.resolve({
				data:
					params?.period === "all"
						? {
								...allTime,
								me: {
									sharing: true,
									standings: [
										...ME.standings,
										{
											exerciseName: "Overhead Press",
											rank: 1,
											participantCount: 1,
											bestWeight: 135,
											bestReps: 5,
											change: null,
											ahead: null,
										},
									],
								},
							}
						: { ...DATA, me: ME },
			}),
		);
		renderCommunity();
		await showLeaderboard();
		await choosePeriod(user, "All Time");
		await user.click(
			await screen.findByRole("button", { name: /overhead press.*#1/i }),
		);
		expect(screen.getByText("You're #1")).toBeInTheDocument();
		await choosePeriod(user, "This Month");
		await waitFor(async () =>
			expect(await liftChips()).not.toContain("Overhead Press"),
		);
		expect(
			screen.getByRole("button", { name: /^Bench Press/ }),
		).toHaveAttribute("aria-pressed", "true");
	});
});

// ── Choose lifts ─────────────────────────────────────────────────────────────

const ME_WITH_ZERCHER = {
	sharing: true,
	standings: [
		...ME.standings,
		{
			exerciseName: "Zercher Squats",
			rank: 2,
			participantCount: 2,
			bestWeight: 115,
			bestReps: 5,
			change: null,
			ahead: entry(1, "bob", 135, 5),
		},
	],
};

// The board has loaded once its ranked list shows.
// Signed in, Community opens on Calendar: tap Leaderboard to see the boards.
async function showLeaderboard() {
	const view = await screen.findByRole("group", { name: "View" });
	fireEvent.click(within(view).getByRole("button", { name: "Leaderboard" }));
}

function boardLoaded() {
	return screen.findByRole("list", { name: / leaderboard$/ });
}

// Names of the lift chips, without your rank (the Edit lifts button isn't one).
async function liftChips() {
	const group = await screen.findByRole("group", { name: "Lift" });
	return within(group)
		.getAllByRole("button")
		.filter((b) => b.hasAttribute("aria-pressed"))
		.map((b) => b.textContent.replace(/ #\d+$/, ""));
}

// A lift chip; signed in, its name ends with your rank ("Squats #2").
async function pickLift(user, name) {
	const group = await screen.findByRole("group", { name: "Lift" });
	await user.click(
		within(group).getByRole("button", {
			name: new RegExp(`^${name}( #\\d+)?$`),
		}),
	);
}

async function periodButton(label) {
	const group = await screen.findByRole("group", { name: "Period" });
	return within(group).getByRole("button", { name: label });
}

async function choosePeriod(user, label) {
	await user.click(await periodButton(label));
}

describe("Community — choose lifts", () => {
	it("signed in starts on the featured lifts, for the Lift menu and standing cards", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME_WITH_ZERCHER } });
		renderCommunity();
		await showLeaderboard();
		await boardLoaded();
		expect(await liftChips()).toEqual(["Bench Press", "Squats"]);
		expect(
			screen.getByRole("button", { name: "Edit Lifts" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /zercher squats.*#2/i }),
		).not.toBeInTheDocument();
	});

	it("adding a lift in Choose lifts adds it to the Lift menu and standing, and remembers it", async () => {
		const user = userEvent.setup();
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME_WITH_ZERCHER } });
		renderCommunity();
		await showLeaderboard();
		await user.click(await screen.findByRole("button", { name: "Edit Lifts" }));
		const dialog = screen.getByRole("dialog", { name: "Choose Lifts" });
		await user.click(within(dialog).getByLabelText(/zercher squats/i));
		await user.click(within(dialog).getByRole("button", { name: "Done" }));

		expect(await liftChips()).toEqual([
			"Bench Press",
			"Squats",
			"Zercher Squats",
		]);
		expect(
			screen.getByRole("button", { name: /zercher squats.*#2/i }),
		).toBeInTheDocument();
		expect(JSON.parse(localStorage.getItem("community.chosenLifts"))).toEqual([
			"Squats",
			"Bench Press",
			"Zercher Squats",
			// featured lifts with no board this period stay chosen
			"Bicep Curls",
			"Lateral Raises",
			"Lat Pulldowns",
			"Romanian Deadlifts",
			"Incline Bench Press",
		]);
	});

	it("uses the saved choice on the next visit", async () => {
		signIn();
		localStorage.setItem(
			"community.chosenLifts",
			JSON.stringify(["Zercher Squats"]),
		);
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME_WITH_ZERCHER } });
		renderCommunity();
		await showLeaderboard();
		await boardLoaded();
		expect(await liftChips()).toEqual(["Zercher Squats"]);
		expect(
			screen.queryByRole("button", { name: /bench press.*#12/i }),
		).not.toBeInTheDocument();
	});

	it("unticking a lift removes it, Cancel changes nothing", async () => {
		const user = userEvent.setup();
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		await user.click(await screen.findByRole("button", { name: "Edit Lifts" }));
		let dialog = screen.getByRole("dialog", { name: "Choose Lifts" });
		await user.click(within(dialog).getByLabelText(/^squats/i));
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(await liftChips()).toEqual(["Bench Press", "Squats"]);
		expect(localStorage.getItem("community.chosenLifts")).toBeNull();

		await user.click(screen.getByRole("button", { name: "Edit Lifts" }));
		dialog = screen.getByRole("dialog", { name: "Choose Lifts" });
		expect(within(dialog).getByLabelText(/^squats/i)).toHaveAccessibleName(
			/2 lifters.*you #2/i,
		);
		await user.click(within(dialog).getByLabelText(/^squats/i));
		await user.click(within(dialog).getByRole("button", { name: "Done" }));
		expect(await liftChips()).toEqual(["Bench Press"]);
		expect(
			JSON.parse(localStorage.getItem("community.chosenLifts")),
		).not.toContain("Squats");
	});

	it("says when chosen lifts have no board this period", async () => {
		signIn();
		localStorage.setItem(
			"community.chosenLifts",
			JSON.stringify(["Overhead Press"]),
		);
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		expect(
			await screen.findByText(/none of your chosen lifts have been logged/i),
		).toBeInTheDocument();
		expect(
			screen.getByText(/not ranked on any of your chosen lifts/i),
		).toBeInTheDocument();
	});

	it("explains how to pick lifts when none are chosen", async () => {
		signIn();
		localStorage.setItem("community.chosenLifts", JSON.stringify([]));
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		expect(await screen.findByText(/no lifts chosen/i)).toBeInTheDocument();
		expect(
			screen.queryByRole("list", { name: / leaderboard$/ }),
		).not.toBeInTheDocument();
	});
});

// ── Signed out ───────────────────────────────────────────────────────────────

describe("Community — signed out", () => {
	it("pitches the app with sign-in and sign-up links, and loads no one's data", () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		renderCommunity();
		expect(
			screen.getByRole("heading", { name: "Log lifts. Beat your friends." }),
		).toBeInTheDocument();
		expect(screen.getByText(/how it works/i)).toBeInTheDocument();
		for (const link of screen.getAllByRole("link", { name: /^sign in$/i }))
			expect(link).toHaveAttribute("href", "/login");
		const signups = screen.getAllByRole("link", {
			name: /create free account/i,
		});
		expect(signups.length).toBeGreaterThan(0);
		for (const link of signups)
			expect(link).toHaveAttribute("href", "/login?mode=signup");
		expect(mockApiGet).not.toHaveBeenCalled();
		expect(screen.queryByText("Lifters sharing")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("list", { name: / leaderboard$/ }),
		).not.toBeInTheDocument();
	});
});

describe("Community — signed out, get started bar", () => {
	it("has a bar to create an account or sign in", () => {
		renderCommunity();
		const bar = screen.getByRole("region", { name: "Get Started" });
		expect(
			within(bar).getByRole("link", { name: "Create Free Account" }),
		).toHaveAttribute("href", "/login?mode=signup");
		expect(
			within(bar).getByText(/already have an account/i),
		).toBeInTheDocument();
		expect(within(bar).getByRole("link", { name: "Sign In" })).toHaveAttribute(
			"href",
			"/login",
		);
	});
});

// ── Signed in ────────────────────────────────────────────────────────────────

describe("Community — signed in", () => {
	it("shows your rank on each lift chip, and no separate standing cards", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		const chips = await screen.findByRole("group", { name: "Lift" });
		expect(
			within(chips).getByRole("button", { name: "Bench Press #12" }),
		).toBeInTheDocument();
		expect(
			within(chips).getByRole("button", { name: "Squats #2" }),
		).toBeInTheDocument();
		expect(screen.queryByText("Your standing")).not.toBeInTheDocument();
	});

	it("says on your row what it takes to move up", async () => {
		const user = userEvent.setup();
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		const bench = await boardLoaded();
		const mine = within(bench).getByText("kavin").closest("li");
		expect(
			within(mine).getByText("10 lbs to pass dana (#11)"),
		).toBeInTheDocument();
		await pickLift(user, "Squats");
		const squats = screen.getByRole("list", { name: "Squats leaderboard" });
		expect(
			within(within(squats).getByText("kavin").closest("li")).getByText(
				"130 lbs to pass alice (#1)",
			),
		).toBeInTheDocument();
	});

	it("adds your own row under the top ten when you rank lower", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		await boardLoaded();
		const rest = screen.getByRole("list", { name: "Bench Press leaderboard" });
		const mine = within(rest).getByText("kavin").closest("li");
		expect(mine).toHaveClass("lb-row-me");
		expect(within(mine).getByText("12")).toBeInTheDocument();
		expect(within(mine).getByText("185 lbs × 5")).toBeInTheDocument();
	});

	it("highlights your row when you're in the top ten", async () => {
		const user = userEvent.setup();
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		await user.click(
			await screen.findByRole("button", { name: /squats.*#2/i }),
		);
		// Second place: your row is highlighted among the top ten.
		const board = screen.getByRole("list", { name: "Squats leaderboard" });
		expect(within(board).getByText("kavin").closest("li")).toHaveClass(
			"lb-row-me",
		);
		expect(screen.getByRole("button", { name: "Squats #2" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("asks you to turn on sharing when you're not on the boards", async () => {
		signIn();
		mockApiGet.mockResolvedValue({
			data: { ...DATA, me: { sharing: false, standings: [] } },
		});
		renderCommunity();
		await showLeaderboard();
		expect(
			await screen.findByText(/to see where you rank/i),
		).toBeInTheDocument();
		expect(screen.getByText("Show My Lifts to Friends")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
			"href",
			"/settings",
		);
	});

	it("counts reps when the lifter ahead has the same weight", async () => {
		signIn();
		mockApiGet.mockResolvedValue({
			data: {
				...DATA,
				me: {
					sharing: true,
					standings: [
						{
							exerciseName: "Bench Press",
							rank: 3,
							participantCount: 18,
							bestWeight: 185,
							bestReps: 6,
							change: null,
							ahead: entry(2, "mira", 185, 7),
						},
					],
				},
				exercises: [
					{
						...DATA.exercises[1],
						entries: [
							entry(1, "lee", 200, 5),
							entry(2, "mira", 185, 7),
							entry(3, "kavin", 185, 6),
						],
					},
				],
			},
		});
		renderCommunity();
		await showLeaderboard();
		expect(
			await screen.findByText("2 reps to pass mira (#2)"),
		).toBeInTheDocument();
	});

	it("tells a sharing lifter with no lifts this period how to get ranked", async () => {
		signIn();
		mockApiGet.mockResolvedValue({
			data: { ...DATA, me: { sharing: true, standings: [] } },
		});
		renderCommunity();
		await showLeaderboard();
		expect(
			await screen.findByText(/log a lift this period/i),
		).toBeInTheDocument();
	});

	it("has no sign-up pitch", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		await boardLoaded();
		expect(
			screen.queryByRole("link", { name: /create free account/i }),
		).not.toBeInTheDocument();
	});
});

// ── Calendar view ────────────────────────────────────────────────────────────

describe("Community — calendar view", () => {
	it("signed in opens on Calendar, fetching /shared-calendar and showing entries", async () => {
		signIn();
		const today = localDateStr(new Date());
		mockApiGet.mockImplementation((url) => {
			if (url === "/shared-calendar") {
				return Promise.resolve({
					data: {
						totalUsers: 1,
						entries: [
							{
								username: "dana",
								sessionDate: today,
								sets: [
									{
										exerciseName: "Pull-ups",
										setNumber: 1,
										reps: 10,
										weightLbs: 0,
									},
								],
							},
						],
					},
				});
			}
			return Promise.resolve({ data: { ...DATA, me: ME } });
		});

		renderCommunity();
		const view = await screen.findByRole("group", { name: "View" });

		await waitFor(() => {
			expect(mockApiGet).toHaveBeenCalledWith("/shared-calendar");
			const day = screen.getByRole("region", { name: /day details/i });
			expect(within(day).getByText("dana")).toBeInTheDocument();
			expect(within(day).getByText(/pull-ups/i)).toBeInTheDocument();
		});
		expect(
			within(view).getByRole("button", { name: "Calendar" }),
		).toHaveAttribute("aria-pressed", "true");
	});
});

// ── Redesign: rank chips, ranked list, period switch, new bests, activity ───

describe("Community — redesigned board", () => {
	it("lift chips pick the board", async () => {
		const user = userEvent.setup();
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		const chips = await screen.findByRole("group", { name: "Lift" });
		const names = within(chips)
			.getAllByRole("button", { pressed: false })
			.concat(within(chips).getAllByRole("button", { pressed: true }))
			.map((b) => b.textContent);
		expect(names).toEqual(
			expect.arrayContaining(["Bench Press #12", "Squats #2"]),
		);
		expect(
			within(chips).getByRole("button", { name: "Bench Press #12" }),
		).toHaveAttribute("aria-pressed", "true");

		await user.click(within(chips).getByRole("button", { name: "Squats #2" }));
		expect(
			within(chips).getByRole("button", { name: "Squats #2" }),
		).toHaveAttribute("aria-pressed", "true");
		const board = screen.getByRole("list", { name: "Squats leaderboard" });
		expect(within(board).getByText("alice")).toBeInTheDocument();
		expect(within(board).getByText("405 lbs × 2")).toBeInTheDocument();
	});

	it("ranks everyone in one list, with medals on the top three", async () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		const board = await boardLoaded();
		expect(
			screen.queryByRole("list", { name: "Top three" }),
		).not.toBeInTheDocument();
		const rows = within(board).getAllByRole("listitem");
		expect(rows).toHaveLength(10);
		expect(rows[0]).toHaveTextContent("lifter1");
		expect(rows[3]).toHaveTextContent("lifter4");
		for (const n of [1, 2, 3])
			expect(within(rows[n - 1]).getByText(String(n))).toHaveClass(
				`lb-rank-${n}`,
			);
		expect(within(rows[3]).getByText("4")).not.toHaveClass("lb-rank-4");
	});

	it("draws each best set as a bar against first place", async () => {
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		const board = await boardLoaded();
		const bar = (name) =>
			within(board).getByText(name).closest("li").querySelector(".lb-bar i")
				.style.width;
		expect(bar("lifter1")).toBe("100%");
		// 210 of 300 lbs
		expect(bar("lifter10")).toBe("70%");
	});

	it("the period switch in the card switches to All time", async () => {
		const user = userEvent.setup();
		mockApiGet.mockResolvedValue({ data: DATA });
		signIn();
		renderCommunity();
		await showLeaderboard();
		const board = await screen.findByRole("region", { name: "Leaderboard" });
		await user.click(
			within(within(board).getByRole("group", { name: "Period" })).getByRole(
				"button",
				{ name: "All Time" },
			),
		);
		await waitFor(() =>
			expect(mockApiGet).toHaveBeenLastCalledWith("/leaderboard", {
				params: { period: "all" },
			}),
		);
		expect(await periodButton("All Time")).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("lists the newest bests across lifts, yours as You", async () => {
		signIn();
		const dated = (e, achievedDate) => ({ ...e, achievedDate });
		mockApiGet.mockResolvedValue({
			data: {
				...DATA,
				me: ME,
				exercises: [
					{
						...DATA.exercises[0],
						entries: [
							dated(entry(1, "alice", 405, 2), "2026-10-05"),
							dated(entry(2, "kavin", 275, 5), "2026-10-25"),
						],
					},
					{
						...DATA.exercises[1],
						entries: [dated(entry(1, "dana", 300, 5), "2026-10-15")],
					},
				],
			},
		});
		renderCommunity();
		await showLeaderboard();
		const feed = await screen.findByRole("region", { name: "New Bests" });
		const items = within(feed).getAllByRole("listitem");
		expect(items[0]).toHaveTextContent("You hit 275 lbs × 5");
		expect(items[0]).toHaveTextContent("Squats · #2");
		expect(items[1]).toHaveTextContent("dana hit 300 lbs × 5");
		expect(items[2]).toHaveTextContent("alice hit 405 lbs × 2");
	});

	it("shows the community's sessions and how active you've been", async () => {
		signIn();
		mockApiGet.mockResolvedValue({ data: { ...DATA, me: ME } });
		renderCommunity();
		await showLeaderboard();
		const active = await screen.findByRole("region", { name: "Most Active" });
		expect(within(active).getByText("Community Sessions")).toBeInTheDocument();
		expect(within(active).getByText("3")).toBeInTheDocument();
		expect(within(active).getByText("#2 most active")).toBeInTheDocument();
		expect(within(active).getByText("19 sessions")).toBeInTheDocument();
	});
});

// ── View switch: signed in opens on Calendar, signed out has no switch ──────

describe("Community — view switch", () => {
	function mockBoardAndCalendar(data) {
		mockApiGet.mockImplementation((url) =>
			Promise.resolve({
				data:
					url === "/shared-calendar" ? { totalUsers: 1, entries: [] } : data,
			}),
		);
	}

	it("signed out has no View switch and loads nothing", () => {
		mockBoardAndCalendar(DATA);
		renderCommunity();
		expect(screen.getByText("Progress Logger")).toBeInTheDocument();
		expect(
			screen.queryByRole("group", { name: "View" }),
		).not.toBeInTheDocument();
		expect(mockApiGet).not.toHaveBeenCalled();
	});

	it("signed in lists Calendar first and opens on it", async () => {
		signIn();
		mockBoardAndCalendar({ ...DATA, me: ME });
		renderCommunity();
		const view = await screen.findByRole("group", { name: "View" });
		expect(
			within(view)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["Calendar", "Leaderboard", "Friends"]);
		expect(
			within(view).getByRole("button", { name: "Calendar" }),
		).toHaveAttribute("aria-pressed", "true");
		await screen.findByRole("group", { name: /days/i });
		expect(mockApiGet).toHaveBeenCalledWith("/shared-calendar");
		expect(
			screen.queryByRole("list", { name: / leaderboard$/ }),
		).not.toBeInTheDocument();
	});

	it("signed in, tapping Leaderboard shows the boards", async () => {
		const user = userEvent.setup();
		signIn();
		mockBoardAndCalendar({ ...DATA, me: ME });
		renderCommunity();
		const view = await screen.findByRole("group", { name: "View" });
		await user.click(within(view).getByRole("button", { name: "Leaderboard" }));
		expect(await boardLoaded()).toBeInTheDocument();
		expect(screen.queryByText("Your standing")).not.toBeInTheDocument();
	});
});

describe("Community — bodyweight boards rank by reps", () => {
	const PULL_UPS = {
		exerciseName: "Pull-ups",
		totalSets: 12,
		participantCount: 3,
		bodyweight: true,
		entries: [
			entry(1, "sam", 150, 16),
			entry(2, "kavin", 172, 13),
			entry(3, "jordan", 220, 9),
		],
	};
	const ME_BW = {
		sharing: true,
		standings: [
			{
				exerciseName: "Pull-ups",
				rank: 2,
				participantCount: 3,
				bestWeight: 172,
				bestReps: 13,
				change: null,
				ahead: entry(1, "sam", 150, 16),
				bodyweight: true,
			},
		],
	};

	// Pull-ups is one of the lifts chosen for the boards.
	beforeEach(() =>
		localStorage.setItem("community.chosenLifts", JSON.stringify(["Pull-ups"])),
	);

	it("shows reps, not body weight, and what it takes in reps to move up", async () => {
		signIn();
		mockApiGet.mockResolvedValue({
			data: { ...DATA, exercises: [PULL_UPS], me: ME_BW },
		});
		renderCommunity();
		await showLeaderboard();
		const board = await boardLoaded();
		const rows = within(board).getAllByRole("listitem");
		expect(rows[0]).toHaveTextContent("16 reps");
		expect(rows[0]).not.toHaveTextContent("150");
		const mine = within(board).getByText("kavin").closest("li");
		expect(
			within(mine).getByText("4 reps to pass sam (#1)"),
		).toBeInTheDocument();
	});

	it("bars compare reps against first place", async () => {
		signIn();
		mockApiGet.mockResolvedValue({
			data: { ...DATA, exercises: [PULL_UPS], me: ME_BW },
		});
		renderCommunity();
		await showLeaderboard();
		const board = await boardLoaded();
		const bar = within(board)
			.getByText("jordan")
			.closest("li")
			.querySelector(".lb-bar i");
		// 9 of 16 reps, though jordan is the heaviest
		expect(bar.style.width).toBe("56%");
	});
});

describe("Community — runs and holds boards", () => {
	const act = (rank, username, value, extra = {}) => ({
		rank,
		username,
		value,
		addedWeightLbs: null,
		achievedDate: "2026-10-20",
		...extra,
	});
	const RUNS = {
		...DATA,
		me: ME,
		runBoards: [
			{ name: "Mile", entries: [act(1, "bob", 400), act(2, "kavin", 483)] },
			{ name: "5K", entries: [act(1, "kavin", 1500)] },
		],
		weekDistance: {
			name: "This Week",
			entries: [act(1, "kavin", 8046.7, { achievedDate: null })],
		},
		holdBoards: [
			{
				name: "Plank",
				entries: [
					act(1, "bob", 90),
					act(2, "kavin", 60, { addedWeightLbs: 25 }),
				],
			},
		],
	};

	it("Runs shows best times and miles this week; Holds the longest holds with their weight", async () => {
		const user = userEvent.setup();
		mockApiGet.mockResolvedValue({ data: RUNS });
		signIn();
		renderCommunity();
		await showLeaderboard();

		const kind = await screen.findByRole("group", { name: "Board" });
		await user.click(within(kind).getByRole("button", { name: "Runs" }));
		const mile = await screen.findByRole("list", { name: "Mile leaderboard" });
		expect(within(mile).getAllByRole("listitem")[0]).toHaveTextContent("bob");
		expect(within(mile).getAllByRole("listitem")[0]).toHaveTextContent("6:40");
		expect(within(mile).getAllByRole("listitem")[1]).toHaveTextContent("8:03");

		const boards = screen.getByRole("group", { name: "Run board" });
		await user.click(
			within(boards).getByRole("button", { name: "Miles This Week" }),
		);
		const week = screen.getByRole("list", {
			name: "Miles This Week leaderboard",
		});
		expect(week).toHaveTextContent("5 mi");
		// Always this week, so no This Month / All Time switch.
		expect(
			screen.queryByRole("group", { name: "Period" }),
		).not.toBeInTheDocument();

		await user.click(within(kind).getByRole("button", { name: "Holds" }));
		const plank = screen.getByRole("list", { name: "Plank leaderboard" });
		const rows = within(plank).getAllByRole("listitem");
		expect(rows[0]).toHaveTextContent("1:30");
		expect(rows[1]).toHaveTextContent("1:00 +25 lbs");
	});
});
