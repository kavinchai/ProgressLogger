import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DayDetail from "../components/DayDetail";
import { ToastProvider } from "../components/Toast";
import WorkoutBuilderModal from "../components/WorkoutBuilderModal";
import { clearFetchCache } from "../hooks/useFetch";
import { clearMatchCache } from "../utils/exerciseMatches";

vi.mock("../api", () => ({
	default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

import api from "../api";

const DAY = "2026-12-15";
const PUSH = { name: "Push", exercises: ["Bench Press", "Lateral Raises"] };
const PULL = { name: "Pull", exercises: ["Barbell Rows"] };
const set = (exerciseName, setNumber = 1) => ({
	exerciseName,
	setNumber,
	reps: 8,
	weightLbs: 100,
});
const workout = (id, sessionDate, sessionName, ...names) => ({
	id,
	sessionDate,
	sessionName,
	exerciseSets: names.map((n) => set(n)),
});

let saved; // the templates on the server
let workouts;

beforeEach(() => {
	vi.clearAllMocks();
	clearFetchCache();
	clearMatchCache();
	localStorage.clear();
	saved = [PUSH, PULL];
	workouts = [];
	api.get.mockImplementation((url) =>
		Promise.resolve({
			data:
				url === "/workout-templates"
					? saved
					: url === "/workouts"
						? workouts
						: [],
		}),
	);
	api.put.mockImplementation((url, body) => {
		saved = body.templates;
		return Promise.resolve({ data: saved });
	});
	api.post.mockResolvedValue({ data: {} });
});

const openSheet = (props) =>
	render(
		<WorkoutBuilderModal
			prefillDate={DAY}
			onClose={vi.fn()}
			onSaved={vi.fn()}
			{...props}
		/>,
	);
const button = (name) => screen.getByRole("button", { name });
const tap = async (name) =>
	userEvent.click(await screen.findByRole("button", { name }));
const names = () =>
	screen.getAllByLabelText("Exercise name").map((input) => input.value);

describe("Workout templates — starting a workout", () => {
	it("loads the template's exercises, whatever the last workout had", async () => {
		workouts = [
			workout(1, "2026-12-08", "push", "Bench Press"),
			workout(2, "2026-12-09", "Arm Day", "Dips"),
		];
		openSheet();
		await tap("Push");
		expect(names()).toEqual(["Bench Press", "Lateral Raises"]);
		expect(screen.getByLabelText("Session Name")).toHaveValue("Push");
	});

	it("offers a name you've used as a template or a recent name, not both", async () => {
		workouts = [
			workout(1, "2026-12-08", "push", "Bench Press"),
			workout(2, "2026-12-09", "Arm Day", "Dips"),
		];
		openSheet();
		const recent = await screen.findByRole("group", {
			name: "Recent workout names",
		});
		expect(
			within(recent)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["Arm Day"]);
	});

	it("adding to a workout suggests what's left from its template", async () => {
		openSheet({
			existingSession: workout(9, DAY, "Push", "Bench Press"),
		});
		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workout-templates"),
		);
		await userEvent.click(screen.getByLabelText("Exercise name"));
		expect(await screen.findByText("Left From Push")).toBeInTheDocument();
		expect(screen.getByRole("option")).toHaveTextContent("Lateral Raises");
	});

	it("can't be changed when they didn't load, which would replace them", async () => {
		api.get.mockImplementation((url) =>
			url === "/workout-templates"
				? Promise.reject(new Error("Network Error"))
				: Promise.resolve({
						data:
							url === "/workouts"
								? [workout(1, "2026-12-08", "Arms", "Dips")]
								: [],
					}),
		);
		openSheet();
		await screen.findByRole("button", { name: "Arms" });
		expect(
			screen.queryByRole("button", { name: "Edit" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "+ New" }),
		).not.toBeInTheDocument();
		await tap("Arms");
		expect(
			screen.queryByRole("button", { name: "Save as Template" }),
		).not.toBeInTheDocument();
	});
});

describe("Workout templates — skipping an exercise", () => {
	it("✕ deletes it from this workout only, and Undo brings it back", async () => {
		workouts = [
			workout(1, "2026-12-08", "Push", "Bench Press", "Lateral Raises"),
		];
		openSheet();
		await tap("Push");
		await userEvent.click(
			screen.getAllByRole("button", { name: "Log set 1" })[1],
		);
		await tap("Delete Bench Press");
		expect(names()).toEqual(["Lateral Raises"]);
		await tap("Undo");
		expect(names()).toEqual(["Bench Press", "Lateral Raises"]);

		await tap("Delete Bench Press");
		await userEvent.click(button("Add"));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(
			api.post.mock.calls[0][1].exercises.map((ex) => ex.exerciseName),
		).toEqual(["Lateral Raises"]);
		expect(api.put).not.toHaveBeenCalled();
	});

	it("deleting them all leaves a blank exercise to fill in", async () => {
		openSheet();
		await tap("Pull");
		await tap("Delete Barbell Rows");
		expect(names()).toEqual([""]);
		await tap("Undo");
		expect(names()).toEqual(["Barbell Rows"]);
	});
});

describe("Workout templates — creating and changing them", () => {
	it("creates one, then offers it", async () => {
		workouts = [workout(1, "2026-12-09", "Legs", "Squats")];
		openSheet();
		await tap("+ New");
		await userEvent.type(screen.getByLabelText("Template Name"), "Arm Day");
		await tap("Add Exercise");
		// "squat" is the Squats already logged.
		await userEvent.type(screen.getByLabelText("New exercise"), "squat{Enter}");
		await userEvent.type(screen.getByLabelText("New exercise"), "Dips");
		await userEvent.click(button("Save"));
		await tap("Arm Day");
		expect(api.put).toHaveBeenCalledWith("/workout-templates", {
			templates: [
				PUSH,
				PULL,
				{ name: "Arm Day", exercises: ["Squats", "Dips"] },
			],
		});
		expect(names()).toEqual(["Squats", "Dips"]);
	});

	it("needs a name that isn't taken, and an exercise", async () => {
		openSheet();
		await tap("+ New");
		await userEvent.click(button("Save"));
		expect(screen.getByText("Name this template.")).toBeInTheDocument();
		await userEvent.type(screen.getByLabelText("Template Name"), "push");
		await userEvent.click(button("Save"));
		expect(
			screen.getByText("You already have a template called Push."),
		).toBeInTheDocument();
		await userEvent.type(screen.getByLabelText("Template Name"), " B");
		await userEvent.click(button("Save"));
		expect(screen.getByText("Add at least one exercise.")).toBeInTheDocument();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("renames one, reorders and deletes its exercises", async () => {
		saved = [
			{ name: "Push", exercises: ["Bench Press", "Dips", "Flys"] },
			PULL,
		];
		openSheet();
		await tap("Edit");
		await tap("Edit Push");
		const name = screen.getByLabelText("Template Name");
		await userEvent.clear(name);
		await userEvent.type(name, "Chest");
		button("Move Flys").focus();
		await userEvent.keyboard("{ArrowUp}{ArrowUp}");
		await tap("Delete Dips");
		await userEvent.click(button("Save"));
		await screen.findByRole("button", { name: "Edit Chest" });
		expect(saved).toEqual([
			{ name: "Chest", exercises: ["Flys", "Bench Press"] },
			PULL,
		]);
	});

	it("deletes one, with Undo", async () => {
		openSheet();
		await tap("Edit");
		await tap("Edit Push");
		await tap("Delete Template");
		await waitFor(() => expect(saved).toEqual([PULL]));
		await tap("Undo");
		await waitFor(() => expect(saved).toEqual([PUSH, PULL]));
		await tap("Done");
		expect(await screen.findByRole("button", { name: "Push" })).toBeVisible();
	});

	it("two quick deletes both count, and Undo brings back only the last", async () => {
		const LEGS = { name: "Legs", exercises: ["Squats"] };
		saved = [PUSH, PULL, LEGS];
		let answer;
		api.put.mockImplementationOnce(
			() => new Promise((resolve) => (answer = resolve)),
		);
		openSheet();
		await tap("Edit");
		await tap("Edit Push");
		await tap("Delete Template");
		await tap("Edit Pull"); // while the first is still saving
		await tap("Delete Template");
		await waitFor(() => expect(saved).toEqual([LEGS]));
		answer({ data: [] });
		await screen.findByText(/template deleted/);
		await userEvent.click(button("Undo"));
		await waitFor(() => expect(saved).toHaveLength(2));
		expect(saved).toContainEqual(LEGS);
	});

	it("a new one is ready to type its name", async () => {
		render(<button type="button">Start</button>);
		screen.getByRole("button", { name: "Start" }).focus();
		openSheet();
		await tap("+ New");
		expect(screen.getByLabelText("Template Name")).toHaveFocus();
	});

	it("dragging the grip moves an exercise", async () => {
		vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(50);
		saved = [{ name: "Push", exercises: ["Bench Press", "Dips", "Flys"] }];
		openSheet();
		await tap("Edit");
		await tap("Edit Push");
		const at = (type, clientY) =>
			fireEvent(
				button("Move Bench Press"),
				new MouseEvent(type, { bubbles: true, clientY }),
			);
		at("pointerdown", 100);
		at("pointermove", 190);
		at("pointerup", 190);
		await userEvent.click(button("Save"));
		await waitFor(() =>
			expect(saved[0].exercises).toEqual(["Dips", "Flys", "Bench Press"]),
		);
		vi.restoreAllMocks();
	});

	it("Cancel changes nothing, and the workout you'd started is still there", async () => {
		openSheet();
		await userEvent.type(screen.getByLabelText("Exercise name"), "Dips");
		await tap("+ New");
		await userEvent.type(screen.getByLabelText("Template Name"), "Arms");
		await tap("Cancel");
		expect(names()).toEqual(["Dips"]);
		expect(api.put).not.toHaveBeenCalled();
	});

	it("saves a workout with a new name as a template, and offers that only then", async () => {
		openSheet();
		await tap("Push");
		await tap("Delete Bench Press");
		const save = { name: "Save as Template" };
		expect(screen.queryByRole("button", save)).not.toBeInTheDocument();
		await userEvent.type(screen.getByLabelText("Session Name"), " Light");
		await tap("Save as Template");
		expect(
			await screen.findByText("Push Light template saved"),
		).toBeInTheDocument();
		expect(saved).toEqual([
			PUSH,
			PULL,
			{ name: "Push Light", exercises: ["Lateral Raises"] },
		]);
		expect(screen.queryByRole("button", save)).not.toBeInTheDocument();
	});

	it("says so when saving fails, and keeps what you entered", async () => {
		api.put.mockRejectedValue(new Error("boom"));
		openSheet();
		await tap("Edit");
		await tap("Edit Pull");
		await userEvent.type(screen.getByLabelText("Template Name"), " Day");
		await userEvent.click(button("Save"));
		expect(await screen.findByText("Failed to save.")).toBeInTheDocument();
		expect(screen.getByLabelText("Template Name")).toHaveValue("Pull Day");
		expect(screen.getByText("Barbell Rows")).toBeInTheDocument();
	});
});

describe("Workout templates — from the day, without opening a workout", () => {
	const openDay = (props) =>
		render(
			<ToastProvider>
				<DayDetail
					date={DAY}
					onRefetchW={vi.fn()}
					onRefetchN={vi.fn()}
					onRefetchWo={vi.fn()}
					onRefetchS={vi.fn()}
					{...props}
				/>
			</ToastProvider>,
		);

	it("a template's button starts that workout", async () => {
		openDay();
		await tap("Start Push");
		expect(names()).toEqual(["Bench Press", "Lateral Raises"]);
		await userEvent.type(screen.getAllByLabelText("Set 1 reps")[0], "8");
		await userEvent.type(screen.getAllByLabelText("Set 1 weight")[0], "100");
		await userEvent.click(button("Add"));
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith(
				"/workouts",
				expect.objectContaining({ sessionDate: DAY, sessionName: "Push" }),
			),
		);
	});

	it("Templates changes one, and its button follows", async () => {
		openDay();
		await tap("Templates");
		await tap("Edit Pull");
		await userEvent.type(screen.getByLabelText("Template Name"), " Day");
		await userEvent.click(button("Save"));
		await tap("Done");
		await tap("Start Pull Day");
		expect(names()).toEqual(["Barbell Rows"]);
	});

	it("sets left in a closed sheet aren't replaced by a template", async () => {
		openDay();
		await tap("Start Push");
		await userEvent.type(screen.getAllByLabelText("Set 1 reps")[0], "8");
		await tap("Close");
		expect(
			screen.queryByRole("button", { name: "Start Pull" }),
		).not.toBeInTheDocument();
		await tap("Continue workout");
		expect(screen.getAllByLabelText("Set 1 reps")[0]).toHaveValue(8);
	});

	it("a slow load that finishes after a change doesn't undo it", async () => {
		openDay();
		await screen.findByRole("button", { name: "Templates" });
		const load = api.get.getMockImplementation();
		let answer;
		api.get.mockImplementation((url) =>
			url === "/workout-templates"
				? new Promise((resolve) => (answer = resolve))
				: load(url),
		);
		await tap("Templates");
		await tap("Edit Push");
		await tap("Delete Template");
		await screen.findByText("Push template deleted");
		await act(async () => answer({ data: [PUSH, PULL] }));
		expect(
			screen.queryByRole("button", { name: "Edit Push" }),
		).not.toBeInTheDocument();
	});

	it("once there's a workout, they're in its ••• menu", async () => {
		openDay({ workoutEntry: workout(9, DAY, "Push", "Bench Press") });
		await tap("More actions for workout");
		await userEvent.click(
			await screen.findByRole("menuitem", { name: "Templates" }),
		);
		expect(button("Edit Push")).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Start Push" }),
		).not.toBeInTheDocument();
	});
});
