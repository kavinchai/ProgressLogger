/**
 * DayDetail (History day expansion).
 *
 * Mirrors Today: rows tap to edit and swipe (or ••• on the website) to delete,
 * with an Undo bar. When a single workout session already exists for the day,
 * "Add Exercise" adds to that session (existingSession) rather than creating
 * a brand-new workout.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DayDetail from "../components/DayDetail";
import api from "../api";
import useAuthStore from "../store/authStore";
import { writeDraft } from "../utils/workoutDraft";

// ── Modal stubs — each records the props it received ──────────────────────────
vi.mock("../components/WorkoutBuilderModal", () => ({
	default: ({ existingSession, onClose, onExistingExercise }) => (
		<div
			data-testid="workout-modal"
			data-existing-session-id={existingSession?.id ?? ""}
		>
			<button onClick={onClose}>modal-close</button>
			<button
				onClick={() =>
					onExistingExercise({ name: "Bench Press", sets: [{ id: 1 }] })
				}
			>
				stub-existing-lift
			</button>
		</div>
	),
}));
vi.mock("../components/WeightModal", () => ({
	default: () => <div data-testid="weight-modal" />,
}));
// Like the real sheet, it reads `existing` only when it opens.
vi.mock("../components/StepsModal", async () => {
	const { useState } = await import("react");
	return {
		default: function StepsModal({ prefillDate, existing, onSaved }) {
			const [entry] = useState(existing);
			return (
				<div
					data-testid="steps-modal"
					data-existing-id={entry?.id ?? ""}
					data-date={prefillDate}
				>
					<button onClick={onSaved}>steps-save</button>
				</div>
			);
		},
	};
});
vi.mock("../components/MealCards", () => ({
	default: ({ nutritionEntry, getOrCreateNutritionLogId, openAdd }) => (
		<div
			data-testid="meal-cards"
			data-log-id={nutritionEntry?.id ?? ""}
			data-open-add={String(openAdd)}
			data-can-create={String(typeof getOrCreateNutritionLogId === "function")}
		/>
	),
}));
vi.mock("../components/EditExerciseModal", () => ({
	default: ({ exerciseName, sessionId }) => (
		<div
			data-testid="edit-exercise-modal"
			data-name={exerciseName}
			data-session={sessionId}
		/>
	),
}));

vi.mock("../api", () => ({
	default: { delete: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

// One shared toast stub so tests can check the Undo toast.
const toast = vi.hoisted(() => ({
	error: () => {},
	show: () => 1,
	dismiss: () => {},
}));
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

vi.mock("../hooks/useWeightUnit", () => ({
	default: () => ({ unit: "lbs", toDisplay: (x) => x }),
}));
const { setRenamingSession, setRenameValue } = vi.hoisted(() => ({
	setRenamingSession: vi.fn(),
	setRenameValue: vi.fn(),
}));
vi.mock("../hooks/useDayActions", () => ({
	useDayActions: () => ({
		renamingSession: false,
		setRenamingSession,
		renameValue: "",
		setRenameValue,
		submitRename: vi.fn(),
		getOrCreateNutritionLogId: vi.fn(),
	}),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────
const DATE = "2026-05-01";

const SINGLE_SESSION = {
	id: 10,
	sessionDate: DATE,
	sessionName: "Push",
	_sessionCount: 1,
	exerciseSets: [
		{
			id: 1,
			exerciseName: "Bench Press",
			setNumber: 1,
			reps: 8,
			weightLbs: 135,
			_sessionId: 10,
		},
	],
};
const MULTI_SESSION = {
	id: 10,
	sessionDate: DATE,
	sessionName: "Push",
	_sessionCount: 2,
	exerciseSets: [
		{
			id: 1,
			exerciseName: "Bench Press",
			setNumber: 1,
			reps: 8,
			weightLbs: 135,
			_sessionId: 10,
		},
		{
			id: 2,
			exerciseName: "Squat",
			setNumber: 1,
			reps: 5,
			weightLbs: 225,
			_sessionId: 11,
		},
	],
};

// Give weight + steps real entries so they render as "Edit weight" / "Edit steps"
// rows, so the only add buttons left are the workout's.
function renderDetail(workoutEntry) {
	return render(
		<DayDetail
			date={DATE}
			weightEntry={{ id: 99, logDate: DATE, weightLbs: 185 }}
			nutritionEntry={null}
			workoutEntry={workoutEntry}
			stepEntry={{ id: 98, logDate: DATE, steps: 8000 }}
			onRefetchW={vi.fn()}
			onRefetchN={vi.fn()}
			onRefetchWo={vi.fn()}
			onRefetchS={vi.fn()}
		/>,
	);
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("DayDetail — opened from a widget", () => {
	const tapped = (openSheet, props) => (
		<DayDetail
			date={DATE}
			stepEntry={{ id: 98, logDate: DATE, steps: 8000 }}
			openSheet={openSheet}
			onSheetOpened={() => {}}
			{...props}
		/>
	);

	it("asks the meals for Add Meal", () => {
		render(tapped("meal"));
		expect(screen.getByTestId("meal-cards")).toHaveAttribute(
			"data-open-add",
			"true",
		);
	});

	it("starts the steps sheet over when the day changes under it", () => {
		const { rerender } = render(tapped("steps"));
		expect(screen.getByTestId("steps-modal")).toHaveAttribute(
			"data-existing-id",
			"98",
		);

		// Midnight passed: the new day has no steps yet.
		rerender(tapped(null, { date: "2026-05-02", stepEntry: null }));

		expect(screen.getByTestId("steps-modal")).toHaveAttribute(
			"data-existing-id",
			"",
		);
	});
});

describe("DayDetail — meals", () => {
	it("shows the meal boxes even when the day has no nutrition log", () => {
		renderDetail(null);
		const cards = screen.getByTestId("meal-cards");
		expect(cards.dataset.logId).toBe("");
		expect(cards.dataset.canCreate).toBe("true");
		expect(
			screen.queryByRole("button", { name: /\+ meal/i }),
		).not.toBeInTheDocument();
	});

	it("passes the day's nutrition log to the meal rows and shows the totals in the header", () => {
		render(
			<DayDetail
				date={DATE}
				weightEntry={null}
				nutritionEntry={{
					id: 5,
					logDate: DATE,
					dayType: "rest",
					totalCalories: 1390,
					totalProtein: 101,
					meals: [
						{
							id: 1,
							mealLabel: "Breakfast",
							mealName: "Yogurt",
							calories: 450,
							proteinGrams: 38,
						},
					],
				}}
				workoutEntry={null}
				stepEntry={null}
				onRefetchW={vi.fn()}
				onRefetchN={vi.fn()}
				onRefetchWo={vi.fn()}
				onRefetchS={vi.fn()}
			/>,
		);
		expect(screen.getByTestId("meal-cards").dataset.logId).toBe("5");
		expect(
			screen.getByText("Nutrition").closest(".section-header"),
		).toHaveTextContent("1,390 kcal · 101 g");
	});
});

describe("DayDetail — nutrition header", () => {
	it("leaves the totals off when the day has no meals", () => {
		renderDetail(null);
		expect(
			screen.getByText("Nutrition").closest(".section-header"),
		).not.toHaveTextContent("kcal");
	});
});

describe("DayDetail — workout add", () => {
	it("creates a new workout when no session exists for the day", async () => {
		renderDetail(null);
		const add = screen.getByRole("button", { name: "Start workout" });
		expect(add).toHaveTextContent("No workout yet");
		await userEvent.click(add);
		const modal = screen.getByTestId("workout-modal");
		expect(modal.dataset.existingSessionId).toBe("");
	});

	it("appends an exercise to the existing single session", async () => {
		renderDetail(SINGLE_SESSION);
		await userEvent.click(
			screen.getByRole("button", { name: /^Add exercise/i }),
		);
		const modal = screen.getByTestId("workout-modal");
		expect(modal.dataset.existingSessionId).toBe("10");

		// A lift the workout already has opens its own sheet instead.
		await userEvent.click(screen.getByText("stub-existing-lift"));
		expect(screen.queryByTestId("workout-modal")).toBeNull();
		const sheet = screen.getByTestId("edit-exercise-modal");
		expect(sheet.dataset.name).toBe("Bench Press");
		expect(sheet.dataset.session).toBe("10");
	});

	it("adds to the first session when the day has more than one", async () => {
		renderDetail(MULTI_SESSION);
		await userEvent.click(screen.getByRole("button", { name: "Add Exercise" }));
		const modal = screen.getByTestId("workout-modal");
		expect(modal.dataset.existingSessionId).toBe("10");
	});
});

describe("DayDetail — exercise rows", () => {
	it("shows each exercise with its weight and a pill per set", () => {
		renderDetail(MULTI_SESSION);
		const squat = screen.getByRole("button", { name: "Edit Squat" });
		expect(squat.querySelector(".status-row-title")).toHaveTextContent("Squat");
		expect(squat.querySelector(".exercise-row-weight")).toHaveTextContent(
			"225 lbs",
		);
		expect(
			[...squat.querySelectorAll(".set-pill")].map((p) => p.textContent),
		).toEqual(["5"]);
	});

	it("shows No exercises yet for a session with no sets, with Add Exercise", () => {
		renderDetail({ ...SINGLE_SESSION, exerciseSets: [] });
		expect(screen.getByText("No exercises yet")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Add Exercise" }),
		).toBeInTheDocument();
	});

	it("sums up the workout in the header", () => {
		renderDetail(MULTI_SESSION);
		expect(
			screen.getByText("Workout").closest(".section-header"),
		).toHaveTextContent("2 exercises · 2 sets");
	});
});

describe("DayDetail — steps sheet", () => {
	it("tapping the steps row opens the steps sheet for that entry", async () => {
		renderDetail(null);
		await userEvent.click(screen.getByRole("button", { name: "Edit steps" }));
		expect(screen.getByTestId("steps-modal").dataset.existingId).toBe("98");
	});

	it("Add steps opens an empty sheet for the day, which refreshes steps on save", async () => {
		const onRefetchS = vi.fn();
		render(
			<DayDetail
				date={DATE}
				weightEntry={null}
				nutritionEntry={null}
				workoutEntry={null}
				stepEntry={null}
				onRefetchW={vi.fn()}
				onRefetchN={vi.fn()}
				onRefetchWo={vi.fn()}
				onRefetchS={onRefetchS}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Add steps" }));
		const sheet = screen.getByTestId("steps-modal");
		expect(sheet.dataset.existingId).toBe("");
		expect(sheet.dataset.date).toBe(DATE);
		await userEvent.click(screen.getByRole("button", { name: "steps-save" }));
		expect(onRefetchS).toHaveBeenCalledTimes(1);
	});
});

describe("DayDetail — tap, swipe and ••• menus", () => {
	async function chooseFromMenu(menuName, item) {
		await userEvent.click(screen.getByRole("button", { name: menuName }));
		await userEvent.click(screen.getByRole("menuitem", { name: item }));
	}

	function renderWith(props = {}) {
		const refetch = {
			onRefetchW: vi.fn(),
			onRefetchN: vi.fn(),
			onRefetchWo: vi.fn(),
			onRefetchS: vi.fn(),
		};
		render(
			<DayDetail
				date={DATE}
				weightEntry={{ id: 99, logDate: DATE, weightLbs: 185 }}
				nutritionEntry={{ id: 7, logDate: DATE, meals: [] }}
				workoutEntry={SINGLE_SESSION}
				stepEntry={{ id: 98, logDate: DATE, steps: 8000 }}
				{...refetch}
				{...props}
			/>,
		);
		return refetch;
	}

	it("tapping the weight opens it for editing", async () => {
		renderWith();
		await userEvent.click(screen.getByRole("button", { name: "Edit weight" }));
		expect(screen.getByTestId("weight-modal")).toBeInTheDocument();
	});

	it("offers to add weight when the day has none", () => {
		renderWith({ weightEntry: null });
		expect(
			screen.getByRole("button", { name: /^add weight/i }),
		).toBeInTheDocument();
	});

	it("deletes the weight straight away and offers Undo", async () => {
		api.delete.mockResolvedValue({});
		const show = vi.spyOn(toast, "show");
		const { onRefetchW } = renderWith();

		await chooseFromMenu("More actions for Weight", "Delete");

		await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/weight/99"));
		expect(onRefetchW).toHaveBeenCalledTimes(1);
		expect(show).toHaveBeenCalledWith(
			expect.objectContaining({ message: "Weight deleted" }),
		);
	});

	it("deletes steps, the workout and an exercise", async () => {
		api.delete.mockResolvedValue({});
		const { onRefetchS, onRefetchWo } = renderWith();

		await chooseFromMenu("More actions for Steps", "Delete");
		await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/steps/98"));
		expect(onRefetchS).toHaveBeenCalled();

		await chooseFromMenu("More actions for Bench Press", "Delete");
		await waitFor(() =>
			expect(api.delete).toHaveBeenCalledWith("/workouts/10/exercises", {
				params: { name: "Bench Press" },
			}),
		);

		await chooseFromMenu("More actions for workout", "Delete Workout");
		await waitFor(() =>
			expect(api.delete).toHaveBeenCalledWith("/workouts/10"),
		);
		expect(onRefetchWo).toHaveBeenCalled();
	});

	it("opens Rename from the workout menu", async () => {
		renderWith();
		await chooseFromMenu("More actions for workout", "Rename");
		expect(setRenamingSession).toHaveBeenCalledWith(true);
		expect(setRenameValue).toHaveBeenCalledWith("Push");
	});

	it("swaps the No workout row for Add Exercise once the day has a workout", () => {
		renderWith();
		expect(screen.queryByText("No workout yet")).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /^Add exercise/i }),
		).toBeInTheDocument();
	});
});

describe("DayDetail — sets kept from a closed sheet", () => {
	const keep = (isAdding, date = DATE) =>
		writeDraft("alice", {
			date,
			isAdding,
			unit: "lbs",
			sessionName: "",
			exercises: [
				{ exerciseName: "Dips", sets: [{ setNumber: 1, reps: "8" }] },
			],
		});
	beforeEach(() => {
		localStorage.clear();
		useAuthStore.setState({ username: "alice" });
	});

	it("offers to continue an unsaved workout, on its own day only", async () => {
		keep(false, "2026-04-30");
		const { unmount } = renderDetail(null);
		expect(
			screen.getByRole("button", { name: "Start workout" }),
		).toBeInTheDocument();
		unmount();
		keep(false);
		renderDetail(null);
		await userEvent.click(
			screen.getByRole("button", { name: "Continue workout" }),
		);
		expect(screen.getByTestId("workout-modal")).toBeInTheDocument();
	});

	it("offers to continue an exercise being added to a workout", async () => {
		keep(true);
		renderDetail(SINGLE_SESSION);
		await userEvent.click(
			screen.getByRole("button", { name: "Continue Dips" }),
		);
		expect(screen.getByTestId("workout-modal")).toHaveAttribute(
			"data-existing-session-id",
			"10",
		);
	});
});
