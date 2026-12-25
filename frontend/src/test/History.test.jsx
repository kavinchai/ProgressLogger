/**
 * History — one calendar you can tune.
 *
 * Chips choose what shows on each date (Calories / Protein / Steps rings, a
 * Workout dot, the Weight number). One round button switches Month ↔ Week,
 * swiping moves a month (or week) at a time, tapping a day shows it in the
 * card below, and the card opens the editable day in a sheet.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import History from "../pages/History";

vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapDelete: vi.fn(),
	tapLight: vi.fn(),
	tapSelection: vi.fn(),
}));
vi.mock("../pages/History.css", () => ({}));

vi.mock("../components/DayDetail", () => ({
	default: ({ date }) => (
		<div data-testid="day-detail">DayDetail for {date}</div>
	),
}));

const swipe = vi.hoisted(() => ({ current: null }));
vi.mock("../hooks/useSwipe", () => ({
	default: (opts) => {
		swipe.current = opts;
		return {};
	},
}));

vi.mock("../hooks/useWeightLog", () => ({ default: vi.fn() }));
vi.mock("../hooks/useNutrition", () => ({ default: vi.fn() }));
vi.mock("../hooks/useWorkouts", () => ({ default: vi.fn() }));
vi.mock("../hooks/useSteps", () => ({ default: vi.fn() }));
vi.mock("../hooks/useWeightUnit", () => ({ default: vi.fn() }));
const mockGoals = vi.hoisted(() => ({
	calorieTargetTraining: 2600,
	calorieTargetRest: 2000,
	proteinTarget: 180,
	stepsTarget: 10000,
}));
vi.mock("../hooks/useUserProfile", () => ({
	default: () => ({ goals: mockGoals }),
}));

import useWeightLog from "../hooks/useWeightLog";
import useNutrition from "../hooks/useNutrition";
import useWorkouts from "../hooks/useWorkouts";
import useSteps from "../hooks/useSteps";
import useWeightUnit from "../hooks/useWeightUnit";

// "Today" is Wednesday 2026-04-15. April 2026 starts on a Wednesday.
beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 3, 15, 12, 0, 0) });
	localStorage.clear();
	vi.clearAllMocks();
	useWeightUnit.mockReturnValue({ unit: "lbs", toDisplay: (v) => v });
	useWeightLog.mockReturnValue({
		data: [{ id: 1, logDate: "2026-04-10", weightLbs: 180.4 }],
		refetch: vi.fn(),
	});
	useNutrition.mockReturnValue({
		data: [
			{
				id: 11,
				logDate: "2026-04-10",
				dayType: "training",
				totalCalories: 2600,
				totalProtein: 90,
				meals: [{ id: 100, mealName: "eggs", calories: 2600 }],
			},
			{
				id: 12,
				logDate: "2026-03-20",
				dayType: "rest",
				totalCalories: 1000,
				totalProtein: 50,
				meals: [{ id: 101, mealName: "toast", calories: 1000 }],
			},
		],
		refetch: vi.fn(),
	});
	useWorkouts.mockReturnValue({
		data: [
			{
				id: 21,
				sessionDate: "2026-04-10",
				sessionName: "Push Day",
				exerciseSets: [],
			},
		],
		refetch: vi.fn(),
	});
	useSteps.mockReturnValue({
		data: [{ id: 31, logDate: "2026-04-10", steps: 5000 }],
		refetch: vi.fn(),
	});
});

afterEach(() => {
	vi.useRealTimers();
});

function renderHistory(path = "/history") {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<History />
		</MemoryRouter>,
	);
}

const day = (iso) => screen.getByTestId(`calendar-day-${iso}`);
const ring = (iso, metric) => day(iso).querySelector(`[data-ring="${metric}"]`);
const heading = () => screen.getByRole("heading", { level: 1 });
const card = () => screen.getByRole("region", { name: "Selected day" });

describe("History — month view", () => {
	it("opens on this month with today selected", () => {
		renderHistory();
		expect(heading()).toHaveTextContent("April 2026");
		expect(day("2026-04-01")).toBeInTheDocument();
		expect(day("2026-04-30")).toBeInTheDocument();
		expect(day("2026-04-15")).toHaveAttribute("aria-current", "date");
		expect(within(card()).getByText("Today · Wed, Apr 15")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
	});

	it("future days can't be picked", () => {
		renderHistory();
		expect(day("2026-04-16")).toBeDisabled();
		expect(day("2026-04-15")).toBeEnabled();
	});

	it("Calories, Protein and Workout are on by default", () => {
		renderHistory();
		const chips = screen.getByRole("group", { name: "Show on calendar" });
		const chip = (name) => within(chips).getByRole("button", { name });
		expect(chip("Calories")).toHaveAttribute("aria-pressed", "true");
		expect(chip("Protein")).toHaveAttribute("aria-pressed", "true");
		expect(chip("Workout")).toHaveAttribute("aria-pressed", "true");
		expect(chip("Weight")).toHaveAttribute("aria-pressed", "false");
		expect(chip("Steps")).toHaveAttribute("aria-pressed", "false");
	});

	it("rings fill toward each goal, full when it's hit", () => {
		renderHistory();
		// 2,600 kcal on a training day = the 2,600 goal; 90 g of a 180 g goal.
		expect(ring("2026-04-10", "calories")).toHaveAttribute(
			"data-progress",
			"1",
		);
		expect(ring("2026-04-10", "protein")).toHaveAttribute(
			"data-progress",
			"0.5",
		);
		expect(ring("2026-04-10", "steps")).toBeNull();
		expect(day("2026-04-10").querySelector(".hcal-dot")).not.toBeNull();
		expect(day("2026-04-10")).toHaveAccessibleName(/workout: push day/i);
	});

	it("rest days use the rest-day calorie goal", () => {
		renderHistory();
		act(() => swipe.current.onRight());
		// 1,000 of the 2,000 rest-day goal.
		expect(ring("2026-03-20", "calories")).toHaveAttribute(
			"data-progress",
			"0.5",
		);
	});

	it("chips add and remove what shows, and are remembered", async () => {
		const { unmount } = renderHistory();
		await userEvent.click(screen.getByRole("button", { name: "Steps" }));
		await userEvent.click(screen.getByRole("button", { name: "Weight" }));
		await userEvent.click(screen.getByRole("button", { name: "Protein" }));

		expect(ring("2026-04-10", "steps")).toHaveAttribute("data-progress", "0.5");
		expect(ring("2026-04-10", "protein")).toBeNull();
		expect(within(day("2026-04-10")).getByText("180.4")).toBeInTheDocument();

		unmount();
		renderHistory();
		expect(screen.getByRole("button", { name: "Steps" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(screen.getByRole("button", { name: "Protein" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
	});

	it("tapping a day opens it in a sheet and the card, and Today goes back", async () => {
		renderHistory();
		await userEvent.click(day("2026-04-10"));
		const sheet = screen.getByRole("dialog", { name: "Fri, Apr 10" });
		expect(within(sheet).getByTestId("day-detail")).toHaveTextContent(
			"DayDetail for 2026-04-10",
		);
		await userEvent.keyboard("{Escape}");
		expect(day("2026-04-10")).toHaveAttribute("aria-pressed", "true");
		expect(within(card()).getByText("Fri, Apr 10")).toBeInTheDocument();
		expect(within(card()).getByText("2,600")).toBeInTheDocument();
		expect(within(card()).getByText("Push Day")).toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: "Today" }));
		expect(within(card()).getByText("Today · Wed, Apr 15")).toBeInTheDocument();
	});

	it("swiping right goes to last month, and never past this month", () => {
		renderHistory();
		expect(swipe.current.canLeft).toBe(false);
		act(() => swipe.current.onRight());
		expect(heading()).toHaveTextContent("March 2026");
		expect(day("2026-03-31")).toBeInTheDocument();
		expect(swipe.current.canLeft).toBe(true);
		act(() => swipe.current.onLeft());
		expect(heading()).toHaveTextContent("April 2026");
	});

	it("Today jumps back from another month", async () => {
		renderHistory();
		act(() => swipe.current.onRight());
		await userEvent.click(screen.getByRole("button", { name: "Today" }));
		expect(heading()).toHaveTextContent("April 2026");
		expect(day("2026-04-15")).toHaveAttribute("aria-pressed", "true");
	});

	it("tapping History in the tab bar again jumps back to today", () => {
		renderHistory();
		act(() => swipe.current.onRight());
		act(() => {
			window.dispatchEvent(
				new CustomEvent("tab-reselect", { detail: "/history" }),
			);
		});
		expect(heading()).toHaveTextContent("April 2026");
	});
});

describe("History — week view", () => {
	it("the round button folds the month into the selected week", async () => {
		renderHistory();
		await userEvent.click(screen.getByRole("button", { name: "Show week" }));
		expect(heading()).toHaveTextContent("Apr 12 – 18");
		const chart = screen.getByRole("group", { name: "Week chart" });
		expect(within(chart).getAllByRole("button")).toHaveLength(7);
		expect(
			screen.getByRole("button", { name: "Show month" }),
		).toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: "Show month" }));
		expect(heading()).toHaveTextContent("April 2026");
	});

	it("shows a bar per chosen measure and a workout badge", async () => {
		renderHistory();
		await userEvent.click(day("2026-04-10"));
		await userEvent.keyboard("{Escape}");
		await userEvent.click(screen.getByRole("button", { name: "Show week" }));
		const col = within(
			screen.getByRole("group", { name: "Week chart" }),
		).getByRole("button", { name: /Apr 10/ });
		expect(col.querySelector('[data-bar="calories"]')).not.toBeNull();
		expect(col.querySelector('[data-bar="protein"]')).not.toBeNull();
		expect(col.querySelector('[data-bar="steps"]')).toBeNull();
		expect(col.querySelector(".hcal-badge.on")).not.toBeNull();
	});

	it("swipes a week at a time and remembers the view", async () => {
		const { unmount } = renderHistory();
		await userEvent.click(screen.getByRole("button", { name: "Show week" }));
		expect(swipe.current.canLeft).toBe(false);
		act(() => swipe.current.onRight());
		expect(heading()).toHaveTextContent("Apr 5 – 11");
		act(() => swipe.current.onRight());
		expect(heading()).toHaveTextContent("Mar 29 – Apr 4");

		unmount();
		renderHistory();
		expect(heading()).toHaveTextContent("Apr 12 – 18");
	});

	it("old /history/weekly and /history/total links open Week and Month", () => {
		const { unmount } = renderHistory("/history/weekly");
		expect(heading()).toHaveTextContent("Apr 12 – 18");
		unmount();
		renderHistory("/history/total");
		expect(heading()).toHaveTextContent("April 2026");
	});
});

describe("History — day card and sheet", () => {
	it("the card opens the editable day in a sheet", async () => {
		renderHistory();
		await userEvent.click(day("2026-04-10"));
		await userEvent.keyboard("{Escape}");
		await userEvent.click(within(card()).getByRole("button"));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByTestId("day-detail")).toHaveTextContent(
			"DayDetail for 2026-04-10",
		);
	});

	it("Done closes the day, like the other sheets that save as you go", async () => {
		renderHistory();
		await userEvent.click(day("2026-04-10"));
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("a day with nothing logged can still be opened to add things", async () => {
		renderHistory();
		await userEvent.click(day("2026-04-14"));
		await userEvent.keyboard("{Escape}");
		expect(within(card()).getByText(/nothing logged/i)).toBeInTheDocument();
		await userEvent.click(within(card()).getByRole("button"));
		expect(screen.getByTestId("day-detail")).toHaveTextContent("2026-04-14");
	});
});

describe("History — swipe hint", () => {
	const hint = () => document.querySelector(".swipe-hint");

	it("hints at the swipe until the first one, then never again", () => {
		const { unmount } = renderHistory();
		expect(hint()).toHaveTextContent("Swipe for earlier months");
		act(() => swipe.current.onRight());
		expect(hint()).toBeNull();
		unmount();
		renderHistory();
		expect(hint()).toBeNull();
	});

	it("says weeks in Week view, and both ways once you've gone back", async () => {
		renderHistory("/history/weekly");
		expect(hint()).toHaveTextContent("Swipe for earlier weeks");
		// A day in this week: nothing later yet.
		await userEvent.click(day("2026-04-13"));
		await userEvent.keyboard("{Escape}");
		expect(hint()).toHaveTextContent("Swipe for earlier weeks");
		await userEvent.click(screen.getByRole("button", { name: "Show month" }));
		await userEvent.click(day("2026-03-31"));
		await userEvent.keyboard("{Escape}");
		expect(hint()).toHaveTextContent("Swipe to change months");
	});
});

describe("History — always six weeks", () => {
	const monthDays = () =>
		screen
			.getAllByTestId(/^calendar-day-/)
			.filter((b) => !b.closest(".is-folded"));

	it("draws six weeks every month, fading the days around it", () => {
		renderHistory();
		// April 2026 needs five weeks; a sixth is added so every month is the same height.
		expect(monthDays()).toHaveLength(42);
		expect(day("2026-03-29")).toHaveClass("is-outside");
		expect(day("2026-03-29")).not.toHaveAttribute("aria-hidden");
		expect(day("2026-03-29")).toBeEnabled();
		expect(day("2026-05-09")).toHaveClass("is-outside");
		expect(day("2026-05-09")).toBeDisabled(); // still in the future
		expect(day("2026-04-01")).not.toHaveClass("is-outside");
	});

	it("tapping a faded day jumps to its month and selects it", async () => {
		renderHistory();
		await userEvent.click(day("2026-03-31"));
		expect(heading()).toHaveTextContent("March 2026");
		expect(day("2026-03-31")).toHaveAttribute("aria-pressed", "true");
		expect(day("2026-03-31")).not.toHaveClass("is-outside");
		expect(within(card()).getByText("Tue, Mar 31")).toBeInTheDocument();
	});

	it("doesn't add a week to a month that already needs six", () => {
		renderHistory();
		// Back to November 2025: Saturday the 1st, 30 days, six weeks.
		for (let i = 0; i < 5; i++) act(() => swipe.current.onRight());
		expect(heading()).toHaveTextContent("November 2025");
		expect(monthDays()).toHaveLength(42);
		expect(day("2025-12-06")).toHaveClass("is-outside");
		expect(screen.queryByTestId("calendar-day-2025-12-07")).toBeNull();
	});
});

describe("History — card title, Workout tile and empty values", () => {
	const tile = (label) =>
		within(card()).getByText(label, { selector: ".hcal-tile-label" })
			.parentElement;
	const withNutrition = (...extra) => {
		const base = useNutrition.getMockImplementation()().data;
		useNutrition.mockReturnValue({
			data: [...base, ...extra],
			refetch: vi.fn(),
		});
	};
	const entry = (logDate, dayType) => ({
		id: logDate,
		logDate,
		dayType,
		totalCalories: 500,
		totalProtein: 20,
		meals: [{ id: logDate, mealName: "x", calories: 500 }],
	});

	it("titles today and yesterday first, other days with a short date", async () => {
		withNutrition(
			entry("2026-04-15", "training"),
			entry("2026-04-14", "training"),
		);
		renderHistory();
		expect(within(card()).getByText("Today · Wed, Apr 15")).toBeInTheDocument();
		await userEvent.click(day("2026-04-14"));
		await userEvent.keyboard("{Escape}");
		expect(
			within(card()).getByText("Yesterday · Tue, Apr 14"),
		).toBeInTheDocument();
		await userEvent.click(day("2026-04-10"));
		expect(within(card()).getByText("Fri, Apr 10")).toBeInTheDocument();
	});

	it("a training day with no workout shows — today and None before", async () => {
		withNutrition(
			entry("2026-04-15", "training"),
			entry("2026-04-14", "training"),
		);
		renderHistory();
		expect(tile("Workout")).toHaveTextContent("Workout—");
		await userEvent.click(day("2026-04-14"));
		expect(tile("Workout")).toHaveTextContent("WorkoutNone");
	});

	it("says Rest only on a day set to Rest", async () => {
		withNutrition(entry("2026-04-13", "rest"));
		renderHistory();
		await userEvent.click(day("2026-04-13"));
		expect(tile("Workout")).toHaveTextContent("WorkoutRest");
	});

	it("empty values show a proper dash", async () => {
		withNutrition(entry("2026-04-13", "rest"));
		renderHistory();
		await userEvent.click(day("2026-04-13"));
		expect(tile("Weight")).toHaveTextContent("Weight—");
		expect(tile("Steps")).toHaveTextContent(/^Steps—/);
		expect(within(card()).queryByText("--")).toBeNull();
	});
});
