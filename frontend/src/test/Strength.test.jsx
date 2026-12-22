/**
 * Progress (Strength) page — a list of chosen lifts and a detail screen.
 *
 * The page is structured as:
 *   1. Large title with Edit (opens Choose lifts) and a sort/range menu
 *   2. A row per chosen lift (kept in localStorage; defaults to every
 *      lift the user has logged). Lifts not trained in the selected
 *      range stay in the list, dimmed.
 *   3. Tapping a row opens the lift: big number, chart, range control,
 *      facts and its sessions. Back returns to the list.
 *   4. "Choose Lifts" dialog: every logged lift with a checkbox, search,
 *      filter chips, and lifts trained in the range listed first.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Strength from "../pages/Strength";

vi.mock("../pages/Strength.css", () => ({}));

vi.mock("recharts", () => ({
	LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
	Line: () => null,
	XAxis: () => null,
	YAxis: ({ ticks }) => <div data-testid="y-axis" data-low={ticks[0]} />,
	CartesianGrid: () => null,
	Tooltip: () => null,
	ResponsiveContainer: ({ children }) => <div>{children}</div>,
}));

const mockApiGet = vi.fn();
vi.mock("../api", () => ({
	default: { get: (...args) => mockApiGet(...args) },
}));

vi.mock("../hooks/useWeightUnit", () => ({
	default: () => ({ unit: "lbs", toDisplay: (v) => v, toggleUnit: vi.fn() }),
}));

const STORAGE_KEY = "strength.chosenLifts";

const s = (sessionDate, maxWeightLbs, setCount = 3, repScheme = "5/5/5") => ({
	sessionDate,
	maxWeightLbs,
	setCount,
	repScheme,
});

// Fake today: 2026-04-15. 3M cutoff = 2026-01-15, 4W cutoff = 2026-03-18.
const STRENGTH_DATA = [
	{
		exerciseName: "Bench Press",
		data: [
			s("2026-04-01", 135, 3, "8/8/8"),
			s("2026-04-08", 145, 3, "6/6/6"),
			s("2026-04-15", 155, 3, "5/5/5"),
		],
	},
	{
		exerciseName: "Squat",
		data: [s("2026-04-05", 185, 5), s("2026-04-12", 195, 5)],
	},
	{ exerciseName: "Deadlift", data: [s("2025-09-01", 225)] },
	{ exerciseName: "Bicep Curl", data: [s("2026-04-10", 30)] },
	{ exerciseName: "Old Row", data: [s("2025-06-01", 100)] },
];

// Latest first, as they show by default.
const ALL_LIFTS = ["Bench Press", "Squat", "Bicep Curl", "Deadlift", "Old Row"];
// Saved in "Choose Lifts": the other two are hidden.
const chooseThree = () =>
	localStorage.setItem(
		STORAGE_KEY,
		JSON.stringify(["Bench Press", "Squat", "Deadlift"]),
	);

const cardNames = () =>
	within(screen.getByTestId("lift-grid"))
		.getAllByRole("button")
		.map((b) => b.getAttribute("aria-label"));

async function renderLoaded(data = STRENGTH_DATA) {
	mockApiGet.mockResolvedValue({ data });
	render(<Strength />);
	await screen.findByTestId("lift-grid");
}

async function openChooser() {
	await userEvent.click(screen.getByRole("button", { name: "Choose Lifts" }));
	return screen.getByRole("dialog");
}

// The Lifts header's sort menu ("Sort by: Recent").
async function openMenu() {
	await userEvent.click(screen.getByRole("button", { name: /^Sort by:/ }));
	return screen.getByRole("menu", { name: "Sort by" });
}

async function pickFromMenu(name) {
	const menu = await openMenu();
	await userEvent.click(within(menu).getByRole("menuitemradio", { name }));
}

// The subtitle's range menu ("Range: last 3 months").
async function pickRange(name) {
	await userEvent.click(screen.getByRole("button", { name: /^Range:/ }));
	const menu = screen.getByRole("menu", { name: "Range" });
	await userEvent.click(within(menu).getByRole("menuitemradio", { name }));
}

async function openLift(name) {
	await userEvent.click(screen.getByRole("button", { name }));
	await screen.findByRole("button", { name: /Progress/ });
}

const sessionRows = () =>
	screen.getByTestId("session-history-table").querySelectorAll(".ios-row");

beforeEach(() => {
	vi.useFakeTimers({
		toFake: ["Date"],
		now: new Date(2026, 3, 15, 12, 0, 0),
	});
	vi.clearAllMocks();
	localStorage.clear();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("Strength page — states", () => {
	it("shows loading state initially", () => {
		mockApiGet.mockReturnValue(new Promise(() => {}));
		render(<Strength />);
		expect(screen.getByText(/loading/i)).toBeInTheDocument();
	});

	it("shows error state on API failure", async () => {
		mockApiGet.mockRejectedValue(new Error("Network error"));
		render(<Strength />);
		await waitFor(() => {
			expect(screen.getByText(/error/i)).toBeInTheDocument();
		});
	});

	it("shows empty state when no exercises tracked", async () => {
		mockApiGet.mockResolvedValue({ data: [] });
		render(<Strength />);
		await waitFor(() => {
			expect(screen.getByText(/no strength data/i)).toBeInTheDocument();
		});
	});

	it("shows the last loaded data instantly when reopened", async () => {
		await renderLoaded();
		cleanup();
		// The refresh request never finishes, so anything shown comes from cache.
		mockApiGet.mockReturnValue(new Promise(() => {}));
		render(<Strength />);
		expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
		expect(screen.getByTestId("lift-grid")).toBeInTheDocument();
	});
});

describe("Strength page — chosen lift cards", () => {
	it("uses the lifts saved in localStorage, ignoring ones no longer logged", async () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify(["Old Row", "Bicep Curl", "Gone Lift"]),
		);
		await renderLoaded();
		expect(cardNames()).toEqual(["Bicep Curl", "Old Row"]);
	});

	it("shows current max and change in the range on each card", async () => {
		await renderLoaded();
		const bench = screen.getByRole("button", { name: "Bench Press" });
		expect(bench).toHaveTextContent("155 lbs");
		expect(bench).toHaveTextContent("+20");
	});

	it("dims a chosen lift that was not trained in the selected range", async () => {
		await renderLoaded();
		const deadlift = screen.getByRole("button", { name: "Deadlift" });
		expect(deadlift).toHaveClass("lift-row-stale");
		expect(deadlift.querySelector(".ios-badge")).toHaveAttribute(
			"title",
			expect.stringMatching(/not trained in 3M/i),
		);
	});

	it("opens a lift when its row is tapped, and Back returns to the list", async () => {
		await renderLoaded();
		await openLift("Bench Press");
		expect(screen.queryByTestId("lift-grid")).not.toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Bench Press" }),
		).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /Progress/ }));
		expect(screen.getByTestId("lift-grid")).toBeInTheDocument();
	});
});

describe("Strength page — sort", () => {
	it("puts the sort menu on the Lifts header, naming the current sort", async () => {
		await renderLoaded();
		const lifts = screen.getByTestId("lift-grid").closest("section");
		expect(
			within(lifts).getByRole("button", { name: "Sort by: Recent" }),
		).toBeInTheDocument();
		await pickFromMenu("Name");
		expect(
			within(lifts).getByRole("button", { name: "Sort by: Name" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Sort and range" }),
		).not.toBeInTheDocument();
	});

	it("sorts by most recent by default", async () => {
		await renderLoaded();
		const menu = await openMenu();
		expect(
			within(menu).getByRole("menuitemradio", { name: "Recent" }),
		).toHaveAttribute("aria-checked", "true");
		expect(cardNames()).toEqual(ALL_LIFTS);
	});

	it("sorts by biggest change, untrained lifts last", async () => {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify(["Deadlift", "Squat", "Bench Press"]),
		);
		await renderLoaded();
		await pickFromMenu("Biggest Change");
		expect(cardNames()).toEqual(["Bench Press", "Squat", "Deadlift"]);
	});

	it("sorts by name", async () => {
		await renderLoaded();
		await pickFromMenu("Name");
		expect(cardNames()).toEqual([...ALL_LIFTS].sort());
	});
});

describe("Strength page — detail for the selected lift", () => {
	it("shows current max, sessions, improvement and last trained", async () => {
		await renderLoaded();
		await openLift("Bench Press");
		expect(
			within(screen.getByTestId("stat-current-max")).getByText(/155/),
		).toBeInTheDocument();
		expect(
			within(screen.getByTestId("stat-sessions")).getByText("3"),
		).toBeInTheDocument();
		expect(
			within(screen.getByTestId("stat-improvement")).getByText(/\+20/),
		).toBeInTheDocument();
		expect(
			within(screen.getByTestId("stat-last-trained")).getByText(/Today/i),
		).toBeInTheDocument();
	});

	it("shows the lift that was tapped", async () => {
		await renderLoaded();
		await openLift("Squat");
		expect(
			within(screen.getByTestId("stat-current-max")).getByText(/195/),
		).toBeInTheDocument();
		expect(
			within(screen.getByTestId("stat-sessions")).getByText("2"),
		).toBeInTheDocument();
		expect(
			within(screen.getByTestId("stat-last-trained")).getByText(/3 days ago/i),
		).toBeInTheDocument();
	});

	it("renders the chart", async () => {
		await renderLoaded();
		await openLift("Bench Press");
		expect(await screen.findByTestId("line-chart")).toBeInTheDocument();
	});

	it("lists sessions newest first and highlights the PR row", async () => {
		await renderLoaded();
		await openLift("Bench Press");
		const rows = sessionRows();
		expect(rows).toHaveLength(3);
		expect(rows[0]).toHaveTextContent("155 lbs · 5/5/5");
		expect(rows[2]).toHaveTextContent("135 lbs · 8/8/8");
		expect(rows[0]).toHaveClass("strength-pr-row");
		expect(rows[2]).not.toHaveClass("strength-pr-row");
	});

	it("shows a no-sessions message for a lift not trained in the range", async () => {
		await renderLoaded();
		await openLift("Deadlift");
		expect(
			screen.getByText(/no sessions in selected range/i),
		).toBeInTheDocument();
	});
});

// Fake today: 2026-04-15 → 4W 2026-03-18, 3M 2026-01-15, 6M 2025-10-17
const RANGED_DATA = [
	{
		exerciseName: "Bench Press",
		data: [
			s("2025-09-01", 100), // beyond 6M
			s("2026-01-01", 115), // within 6M
			s("2026-02-01", 125), // within 3M
			s("2026-04-01", 135), // within 4W
		],
	},
];

describe("Strength page — list range", () => {
	it("changes the range from the subtitle", async () => {
		await renderLoaded();
		const header = screen.getByRole("banner");
		await userEvent.click(
			within(header).getByRole("button", { name: "Range: last 3 months" }),
		);
		const menu = screen.getByRole("menu", { name: "Range" });
		await userEvent.click(
			within(menu).getByRole("menuitemradio", { name: "6 Months" }),
		);
		expect(
			within(header).getByRole("button", { name: "Range: last 6 months" }),
		).toBeInTheDocument();
	});
});

describe("Strength page — time range", () => {
	it("renders the four range buttons with 3M selected by default", async () => {
		await renderLoaded(RANGED_DATA);
		await openLift("Bench Press");
		const range = screen.getByRole("group", { name: /time range/i });
		for (const label of ["4W", "6M", "All"]) {
			expect(
				within(range).getByRole("button", { name: label }),
			).toHaveAttribute("aria-pressed", "false");
		}
		expect(within(range).getByRole("button", { name: "3M" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("session stat reflects only sessions in the selected range", async () => {
		await renderLoaded(RANGED_DATA);
		await openLift("Bench Press");
		const range = screen.getByRole("group", { name: /time range/i });
		const sessions = () =>
			within(screen.getByTestId("stat-sessions")).getByText(/\d+/).textContent;
		expect(sessions()).toBe("2");
		await userEvent.click(within(range).getByRole("button", { name: "4W" }));
		expect(sessions()).toBe("1");
		await userEvent.click(within(range).getByRole("button", { name: "6M" }));
		expect(sessions()).toBe("3");
		await userEvent.click(within(range).getByRole("button", { name: "All" }));
		expect(sessions()).toBe("4");
	});
});

describe("Strength page — Choose lifts dialog", () => {
	it("opens from the filter icon, with no separate Edit button", async () => {
		await renderLoaded();
		expect(
			screen.queryByRole("button", { name: "Edit" }),
		).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Choose Lifts" }));
		expect(
			screen.getByRole("dialog", { name: "Choose Lifts" }),
		).toBeInTheDocument();
	});

	it("lists every logged lift with chosen ones checked", async () => {
		chooseThree();
		await renderLoaded();
		const dialog = await openChooser();
		expect(within(dialog).getAllByRole("checkbox")).toHaveLength(5);
		expect(
			within(dialog).getByRole("checkbox", { name: /Bench Press/ }),
		).toBeChecked();
		expect(
			within(dialog).getByRole("checkbox", { name: /Bicep Curl/ }),
		).not.toBeChecked();
	});

	it("groups lifts trained in the range ahead of older ones", async () => {
		await renderLoaded();
		const dialog = await openChooser();
		const recent = within(dialog).getByRole("group", {
			name: /trained in the last 3 months/i,
		});
		const older = within(dialog).getByRole("group", { name: /older/i });
		expect(within(recent).getAllByRole("checkbox")).toHaveLength(3);
		expect(
			within(older).getByRole("checkbox", { name: /Deadlift/ }),
		).toBeInTheDocument();
		expect(
			within(older).getByRole("checkbox", { name: /Old Row/ }),
		).toBeInTheDocument();
	});

	it("labels the range filter and rows, and drops the range filter for All", async () => {
		const user = userEvent.setup();
		await renderLoaded();
		let dialog = await openChooser();
		expect(
			within(dialog).getByRole("button", { name: "Trained in 3M · 3" }),
		).toBeInTheDocument();
		expect(
			within(dialog).getByRole("checkbox", { name: /Bench Press/ }),
		).toHaveAccessibleName(/(today|yesterday|days ago).*lbs/);
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

		await pickRange("All Time");
		dialog = await openChooser();
		expect(
			within(dialog).queryByRole("button", { name: /Trained in/ }),
		).not.toBeInTheDocument();
		expect(
			within(dialog).getByRole("group", { name: "All Lifts" }),
		).toBeInTheDocument();
	});

	it("filters the list by search text", async () => {
		await renderLoaded();
		const dialog = await openChooser();
		await userEvent.type(
			within(dialog).getByRole("searchbox", { name: /search exercises/i }),
			"row",
		);
		const boxes = within(dialog).getAllByRole("checkbox");
		expect(boxes).toHaveLength(1);
		expect(boxes[0]).toHaveAccessibleName(/Old Row/);
	});

	it("filters to the selected lifts", async () => {
		chooseThree();
		await renderLoaded();
		const dialog = await openChooser();
		await userEvent.click(
			within(dialog).getByRole("button", { name: /^Selected/ }),
		);
		expect(within(dialog).getAllByRole("checkbox")).toHaveLength(3);
	});

	it("adds a lift on Done and remembers it in localStorage", async () => {
		chooseThree();
		await renderLoaded();
		const dialog = await openChooser();
		await userEvent.click(
			within(dialog).getByRole("checkbox", { name: /Bicep Curl/ }),
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(cardNames()).toContain("Bicep Curl");
		expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toContain(
			"Bicep Curl",
		);
	});

	it("discards changes on Cancel", async () => {
		await renderLoaded();
		const dialog = await openChooser();
		await userEvent.click(
			within(dialog).getByRole("checkbox", { name: /Squat/ }),
		);
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Cancel" }),
		);
		expect(cardNames()).toContain("Squat");
		expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
	});

	it("drops a lift from the list when it is unticked", async () => {
		await renderLoaded();
		const dialog = await openChooser();
		await userEvent.click(
			within(dialog).getByRole("checkbox", { name: /Bench Press/ }),
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
		expect(cardNames()).toEqual(ALL_LIFTS.slice(1));
	});
});

describe("Strength — bodyweight exercises use reps", () => {
	const PULL_UPS = {
		exerciseName: "Pull-ups",
		bodyweight: true,
		data: [
			{
				sessionDate: "2026-04-01",
				maxWeightLbs: 174,
				setCount: 2,
				repScheme: "9/8",
				maxReps: 9,
			},
			{
				sessionDate: "2026-04-14",
				maxWeightLbs: 172,
				setCount: 2,
				repScheme: "13/10",
				maxReps: 13,
			},
		],
	};

	beforeEach(() => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(["Pull-ups"]));
	});

	it("the lift row shows best reps, not body weight", async () => {
		await renderLoaded([PULL_UPS]);
		const row = screen.getByRole("button", { name: "Pull-ups" });
		expect(row).toHaveTextContent("13 reps · BW");
		expect(row).not.toHaveTextContent("174");
		expect(row).toHaveTextContent("+4");
	});

	it("the lift's page shows reps for the best, the change and each session", async () => {
		await renderLoaded([PULL_UPS]);
		await userEvent.click(screen.getByRole("button", { name: "Pull-ups" }));
		expect(screen.getByTestId("stat-current-max")).toHaveTextContent("13 reps");
		expect(screen.getByTestId("stat-improvement")).toHaveTextContent("+4 reps");
		const sessions = screen.getByTestId("session-history-table");
		expect(sessions).toHaveTextContent("BW · 13/10");
		expect(sessions).not.toHaveTextContent("172");
	});
});

describe("Strength page — wording", () => {
	it("says No change when a lift held steady", async () => {
		await renderLoaded([
			{
				exerciseName: "Bench Press",
				data: [s("2026-04-01", 185), s("2026-04-15", 185)],
			},
		]);
		await openLift("Bench Press");
		expect(screen.getByTestId("stat-improvement")).toHaveTextContent(
			"No change in 3 months",
		);
	});

	it("dates the sessions and record with month names", async () => {
		await renderLoaded();
		await openLift("Bench Press");
		expect(sessionRows()[0]).toHaveTextContent("Apr 15");
		expect(screen.getByTestId("session-history-table")).not.toHaveTextContent(
			"4/15",
		);
	});

	it("shows the lifts footer only when some are hidden, with no tap hint", async () => {
		chooseThree();
		await renderLoaded();
		expect(screen.getByText("3 of 5 lifts shown")).toBeInTheDocument();
		expect(screen.queryByText(/tap the filter/i)).toBeNull();
	});

	it("has no lifts footer when every lift shows", async () => {
		await renderLoaded([
			{ exerciseName: "Bench Press", data: [s("2026-04-15", 155)] },
		]);
		expect(screen.queryByText(/lifts shown/i)).toBeNull();
	});
});

describe("Strength page — runs and timed holds", () => {
	const DATA = [
		...STRENGTH_DATA,
		{
			exerciseName: "Run",
			kind: "distance",
			data: [
				{
					sessionDate: "2026-04-14",
					distanceMeters: 4828,
					durationSeconds: 1664,
					setCount: 1,
				},
				{
					sessionDate: "2026-04-01",
					distanceMeters: 3218.7,
					durationSeconds: 1200,
					setCount: 1,
				},
			],
		},
		{
			exerciseName: "Plank",
			kind: "time",
			data: [
				{
					sessionDate: "2026-04-12",
					durationSeconds: 75,
					addedWeightLbs: 25,
					setCount: 2,
				},
				{ sessionDate: "2026-04-02", durationSeconds: 60, setCount: 3 },
			],
		},
	];

	it("a run shows its distance and a hold its longest time, with their own changes", async () => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(["Run", "Plank"]));
		await renderLoaded(DATA);
		expect(screen.getByRole("button", { name: "Run" })).toHaveTextContent(
			"3 mi",
		);
		expect(screen.getByRole("button", { name: "Run" })).toHaveTextContent("+1");
		expect(screen.getByRole("button", { name: "Plank" })).toHaveTextContent(
			"1:15",
		);
		expect(screen.getByRole("button", { name: "Plank" })).toHaveTextContent(
			"+0:15",
		);

		await openLift("Run");
		expect(
			within(screen.getByTestId("stat-current-max")).getByText(/3/),
		).toHaveTextContent("3 mi");
		expect(sessionRows()[0]).toHaveTextContent("3 mi · 27:44");

		await userEvent.click(screen.getByRole("button", { name: /Progress/ }));
		await openLift("Plank");
		expect(sessionRows()[0]).toHaveTextContent("1:15 +25 lbs · 2 sets");
	});

	it("never takes the chart below zero for a run that hasn't changed", async () => {
		const run = (sessionDate) => ({
			...s(sessionDate, 0, 1, "1440"),
			distanceMeters: 5000,
			durationSeconds: 1440,
		});
		mockApiGet.mockResolvedValue({
			data: [
				{
					exerciseName: "Run",
					kind: "distance",
					data: [run("2026-04-01"), run("2026-04-08")],
				},
			],
		});
		render(<Strength />);
		await userEvent.click(await screen.findByRole("button", { name: "Run" }));
		expect(await screen.findByTestId("y-axis")).toHaveAttribute(
			"data-low",
			"0",
		);
	});
});

describe("Strength page — more reps at the same weight", () => {
	const RAISES = {
		exerciseName: "Lateral Raises",
		data: [
			{ ...s("2026-04-01", 20, 3, "15/15/12"), maxReps: 15 },
			{ ...s("2026-04-14", 20, 3, "20/20/20"), maxReps: 20 },
		],
	};

	it("shows the reps gained on the row and the lift's page", async () => {
		await renderLoaded([RAISES]);
		expect(
			screen.getByRole("button", { name: "Lateral Raises" }),
		).toHaveTextContent("+5 reps");
		await openLift("Lateral Raises");
		expect(screen.getByTestId("stat-improvement")).toHaveTextContent(
			"+5 reps last 3 months",
		);
		// The day with more reps is the record.
		expect(sessionRows()[0]).toHaveTextContent("Apr 14PR");
	});

	it("estimates a one-rep max from the best set, not only the heaviest", async () => {
		await renderLoaded([
			{
				exerciseName: "Bench Press",
				data: [
					{ ...s("2026-04-01", 180, 1, "10"), maxReps: 10 }, // 240
					{ ...s("2026-04-14", 200, 1, "3"), maxReps: 3 }, // 220
				],
			},
		]);
		await openLift("Bench Press");
		expect(
			screen.getByText("Estimated 1-Rep Max").closest(".ios-row"),
		).toHaveTextContent("240 lbs");
	});
});

describe("Strength page — every lift by default", () => {
	it("shows all your lifts, and Show All brings back hidden ones", async () => {
		await renderLoaded();
		expect(cardNames()).toEqual(ALL_LIFTS);
		cleanup();

		localStorage.setItem(STORAGE_KEY, JSON.stringify(["Old Row"]));
		await renderLoaded();
		expect(cardNames()).toEqual(["Old Row"]);
		const dialog = await openChooser();
		await userEvent.click(
			within(dialog).getByRole("button", { name: "Show All" }),
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
		expect(cardNames()).toEqual(ALL_LIFTS);
		// No list is kept, so a lift logged later shows too.
		expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
	});
});
