import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WorkoutBuilderModal from "../components/WorkoutBuilderModal";
import { clearFetchCache } from "../hooks/useFetch";

vi.mock("../api", () => ({
	default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));
vi.mock("../components/WorkoutBuilderModal.css", () => ({}));
vi.mock("../components/Modal.css", () => ({}));
vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapSelection: vi.fn(),
	tapDelete: vi.fn(),
}));

import api from "../api";
import useUnitStore from "../store/unitStore";
import { clearMatchCache } from "../utils/exerciseMatches";
import { tapSuccess } from "../native/haptics";

const onClose = vi.fn();
const onSaved = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
	clearMatchCache();
	clearFetchCache();
	localStorage.clear();
	api.get.mockImplementation((url) => {
		if (url === "/workouts/exercise-names")
			return Promise.resolve({ data: ["Bench Press", "Squat", "Deadlift"] });
		return Promise.resolve({ data: [] });
	});
});

describe("WorkoutBuilderModal — rendering", () => {
	it("Cancel button calls onClose", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("WorkoutBuilderModal — exercise management", () => {
	it("starts with one blank exercise and one empty set row", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);

		// One weight input and one reps input — both empty
		const placeholders = screen.getAllByPlaceholderText("0");
		expect(placeholders).toHaveLength(2); // weight + reps for set 1
		expect(placeholders[0].value).toBe("");
		expect(placeholders[1].value).toBe("");
	});

	it("tapping the exercise's header, pencil included, edits its name", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const name = screen.getByLabelText("Exercise name");
		await userEvent.click(name.closest(".wbm-exercise-header"));
		expect(name).toHaveFocus();
	});

	it("the name is typed as is: no autocorrect, and a capital on each word", () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const name = screen.getByLabelText("Exercise name");
		expect(name).toHaveAttribute("autocorrect", "off");
		expect(name).toHaveAttribute("autocapitalize", "words");
	});

	it("[+ set] adds a second set row to an exercise", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);

		// Each set row has its own ✓ button
		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(1);

		await userEvent.click(screen.getByRole("button", { name: /\+ set/i }));

		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(2);
	});
});

describe("WorkoutBuilderModal — autocomplete suggestions", () => {
	it("shows suggestions matching the typed exercise name", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);

		// Wait for exercise names to load, then type a partial name
		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"Bench",
		);

		// Should show "Bench Press" from the mocked list
		await waitFor(() =>
			expect(screen.getByText("Bench Press")).toBeInTheDocument(),
		);
	});

	it("clicking a suggestion fills the exercise name field", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);

		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "Sq");

		await waitFor(() => expect(screen.getByText("Squat")).toBeInTheDocument());
		await userEvent.click(screen.getByText("Squat"));

		expect(screen.getByDisplayValue("Squat")).toBeInTheDocument();
	});

	it("picking what it logs keeps the keyboard on the name and closes the list", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const name = screen.getByLabelText("Exercise name");
		await userEvent.type(name, "Bench");
		await screen.findByText("Bench Press");
		await userEvent.click(screen.getByRole("button", { name: "Distance" }));
		expect(screen.getByRole("button", { name: "Distance" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(name).toHaveFocus();
		expect(screen.queryByText("Bench Press")).not.toBeInTheDocument();
	});

	it("suggestions disappear after selecting one", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);

		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "Sq");

		await waitFor(() => expect(screen.getByText("Squat")).toBeInTheDocument());
		await userEvent.click(screen.getByText("Squat"));

		// Suggestions should no longer be visible
		expect(screen.queryByText("Deadlift")).not.toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — adding one exercise to a workout", () => {
	const bench = (id, setNumber, weightLbs) => ({
		id,
		exerciseName: "Bench Press",
		setNumber,
		reps: 8,
		weightLbs,
	});
	const session = {
		id: 10,
		sessionDate: "2026-01-05",
		sessionName: "Push",
		exerciseSets: [bench(2, 2, 140), bench(1, 1, 135)],
	};
	const onExistingExercise = vi.fn();

	async function addLift(name, weight, reps) {
		render(
			<WorkoutBuilderModal
				existingSession={session}
				onClose={onClose}
				onSaved={onSaved}
				onExistingExercise={onExistingExercise}
			/>,
		);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), name);
		const [w, r] = screen.getAllByPlaceholderText("0");
		await userEvent.type(w, weight);
		await userEvent.type(r, reps);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
	}

	it("shows one blank exercise and saves just that one to the workout", async () => {
		api.post.mockResolvedValue({});
		await addLift("Squat", "225", "5");

		expect(screen.getByText("New Exercise")).toBeInTheDocument();
		expect(screen.queryByPlaceholderText(/push, pull, legs/i)).toBeNull();
		expect(screen.queryByDisplayValue("Bench Press")).toBeNull();
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/workouts/10/exercises", {
				exerciseName: "Squat",
				sets: [{ setNumber: 1, reps: 5, weightLbs: 225 }],
			}),
		);
		expect(onSaved).toHaveBeenCalled();
		expect(onClose).toHaveBeenCalled();
	});

	it("won't add an exercise with no name", async () => {
		render(
			<WorkoutBuilderModal
				existingSession={session}
				onClose={onClose}
				onSaved={onSaved}
				onExistingExercise={onExistingExercise}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		expect(
			await screen.findByText("Add a name and tick at least one set."),
		).toBeInTheDocument();
		expect(api.post).not.toHaveBeenCalled();
	});

	it("a lift already in the workout opens its own sheet with the new sets added", async () => {
		await addLift("bench press", "145", "5");

		await waitFor(() =>
			expect(onExistingExercise).toHaveBeenCalledWith({
				name: "Bench Press",
				sets: [
					session.exerciseSets[1],
					session.exerciseSets[0],
					{ setNumber: 3, reps: 5, weightLbs: 145 },
				],
			}),
		);
		expect(api.post).not.toHaveBeenCalled();
	});
});

describe("WorkoutBuilderModal — form submission", () => {
	it("submits exercise name AND set data (weight + reps) to /workouts", async () => {
		// This test verifies the full payload — a bug that drops set data would fail here.
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByLabelText("Session Name"), "Push");

		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"Bench Press",
		);

		const inputs = screen.getAllByPlaceholderText("0");
		await userEvent.type(inputs[0], "135"); // weight
		await userEvent.type(inputs[1], "8"); // reps

		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/workouts", {
				sessionDate: "2026-01-05",
				sessionName: "Push",
				exercises: [
					{
						exerciseName: "Bench Press",
						sets: [{ setNumber: 1, reps: 8, weightLbs: 135 }],
					},
				],
			});
		});
	});

	it("submits multiple sets for one exercise with correct set numbers", async () => {
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"Deadlift",
		);

		// Set 1
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "315");
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "5");

		// Add set 2
		// Set 2 starts as a copy of set 1, so clear its boxes first.
		await userEvent.click(screen.getByRole("button", { name: /\+ set/i }));
		await userEvent.clear(screen.getByLabelText("Set 2 weight"));
		await userEvent.type(screen.getByLabelText("Set 2 weight"), "335");
		await userEvent.clear(screen.getByLabelText("Set 2 reps"));
		await userEvent.type(screen.getByLabelText("Set 2 reps"), "3");

		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/workouts", {
				sessionDate: "2026-01-05",
				sessionName: null, // empty session name is coerced to null
				exercises: [
					{
						exerciseName: "Deadlift",
						sets: [
							{ setNumber: 1, reps: 5, weightLbs: 315 },
							{ setNumber: 2, reps: 3, weightLbs: 335 },
						],
					},
				],
			});
		});
	});

	it("submit with no exercises sends empty exercises array", async () => {
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith(
				"/workouts",
				expect.objectContaining({
					exercises: [],
				}),
			);
		});
	});

	it("calls onSaved and onClose after a successful submit", async () => {
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() => {
			expect(onSaved).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	it("shows error on failed submit", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Validation error" } },
		});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() =>
			expect(screen.getByText(/validation error/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
	});
});

// ── Name matching ("Did you mean…?") ───────────────────────────────────────

const LAT = { name: "Lat Pulldowns", yourSessions: 31, lifters: 1 };
const RDL = { name: "Romanian Deadlifts", yourSessions: 11, lifters: 1 };
const MATCHES = {
	"Lat Pull Down": { exact: null, same: [LAT], possible: [] },
	"Lat Pulldowns": { exact: LAT, same: [], possible: [] },
	"Romanian Deadlift": { exact: null, same: [RDL], possible: [] },
};

function mockMatches() {
	api.get.mockImplementation((url, config) => {
		if (url === "/workouts/exercise-names")
			return Promise.resolve({ data: ["Lat Pulldowns", "Romanian Deadlifts"] });
		if (url === "/workouts/exercise-matches")
			return Promise.resolve({
				data: MATCHES[config.params.name] ?? {
					exact: null,
					same: [],
					possible: [],
				},
			});
		return Promise.resolve({ data: [] });
	});
}

async function typeExercise(name, { weight = "100", reps = "10" } = {}) {
	const input = screen.getAllByPlaceholderText(/exercise name/i).at(-1);
	await userEvent.type(input, name);
	const zeros = screen.getAllByPlaceholderText("0");
	await userEvent.type(zeros.at(-2), weight);
	await userEvent.type(zeros.at(-1), reps);
	return input;
}

describe("WorkoutBuilderModal — name matching", () => {
	beforeEach(mockMatches);

	it("lists the existing lift first under Same lift? while typing", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"Lat Pull Down",
		);

		const list = await screen.findByRole("listbox", {
			name: /exercise suggestions/i,
		});
		expect(within(list).getByText("Same lift?")).toBeInTheDocument();
		const option = within(list).getAllByRole("option")[0];
		expect(option).toHaveTextContent("Lat Pulldowns");
		expect(option).toHaveTextContent(/Used 31 times/);
	});

	it("asks Did you mean…? after leaving the field, and Use swaps the name", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const input = await typeExercise("Lat Pull Down");

		const card = await screen.findByRole("status");
		expect(card).toHaveTextContent(/did you mean lat pulldowns\?/i);
		await userEvent.click(
			within(card).getByRole("button", { name: /use lat pulldowns/i }),
		);

		expect(input).toHaveValue("Lat Pulldowns");
		expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
		expect(
			await screen.findByText(/matches your existing lift/i),
		).toBeInTheDocument();
	});

	it("a run you've logged before isn't called a lift", async () => {
		MATCHES.Run = {
			exact: { name: "Run", yourSessions: 5, lifters: 1 },
			same: [],
			possible: [],
		};
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "Run");
		await userEvent.tab();
		expect(
			await screen.findByText(/matches your existing exercise/i),
		).toBeInTheDocument();
		expect(screen.queryByText(/existing lift/i)).not.toBeInTheDocument();
	});

	it("Keep saves the typed name and doesn't ask about it again", async () => {
		const { unmount } = render(
			<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />,
		);
		await typeExercise("Lat Pull Down");
		await userEvent.click(
			await screen.findByRole("button", { name: /keep .lat pull down./i }),
		);
		expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
		await userEvent.click(
			screen.getByRole("button", { name: "Discard Workout" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Discard" }));
		unmount();

		api.post.mockResolvedValue({});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await typeExercise("Lat Pull Down");
		// Save waits for the lookup, so this proves the kept name isn't flagged.
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exercises[0].exerciseName).toBe(
			"Lat Pull Down",
		);
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
	});

	it("lists loose matches under Maybe", async () => {
		MATCHES["incline press"] = {
			exact: null,
			same: [],
			possible: [{ name: "Incline Bench Press", yourSessions: 0, lifters: 2 }],
		};
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"incline press",
		);
		const list = await screen.findByRole("listbox", {
			name: /exercise suggestions/i,
		});
		expect(await within(list).findByText("Maybe")).toBeInTheDocument();
		expect(within(list).getByRole("option")).toHaveTextContent(
			/incline bench press.*2 lifters/i,
		);
		expect(within(list).queryByText("Same lift?")).not.toBeInTheDocument();
	});

	it("doesn't flag a name you already use, even if a variant exists", async () => {
		MATCHES["Lat Pulldown"] = {
			exact: { name: "Lat Pulldown", yourSessions: 4, lifters: 1 },
			same: [LAT],
			possible: [],
		};
		api.post.mockResolvedValue({});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await typeExercise("Lat Pulldown");
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
	});

	it("checks close names on save; Use existing names saves the existing name", async () => {
		api.post.mockResolvedValue({});
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await typeExercise("Romanian Deadlift", { weight: "185", reps: "8" });
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		const check = await screen.findByRole("alertdialog", {
			name: /similar names/i,
		});
		expect(check).toHaveTextContent(/romanian deadlift.*romanian deadlifts/i);
		expect(api.post).not.toHaveBeenCalled();

		await userEvent.click(
			within(check).getByRole("button", { name: /use existing names/i }),
		);
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/workouts", {
				sessionDate: "2026-01-05",
				sessionName: null,
				exercises: [
					{
						exerciseName: "Romanian Deadlifts",
						sets: [{ setNumber: 1, reps: 8, weightLbs: 185 }],
					},
				],
			}),
		);
	});

	it("Save as typed keeps the typed name", async () => {
		api.post.mockResolvedValue({});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await typeExercise("Romanian Deadlift");
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await userEvent.click(
			await screen.findByRole("button", { name: /save as typed/i }),
		);

		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exercises[0].exerciseName).toBe(
			"Romanian Deadlift",
		);
	});

	it("a new lift with no close names saves straight away", async () => {
		api.post.mockResolvedValue({});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await typeExercise("Hip Thrust");
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));

		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — naming the workout", () => {
	const named = (id, sessionDate, sessionName) => ({
		id,
		sessionDate,
		sessionName,
		exerciseSets: [],
	});

	it("offers your recent workout names, newest first; tapping one names it", async () => {
		api.get.mockImplementation((url) =>
			Promise.resolve({
				data:
					url === "/workouts"
						? [
								named(1, "2026-01-01", "Legs"),
								named(2, "2026-01-04", "pull"),
								named(3, "2026-01-03", "Push"),
								named(4, "2026-01-02", "Pull"),
								named(5, "2026-01-05", null),
							]
						: [],
			}),
		);
		api.post.mockResolvedValue({});
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-06"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		const recent = await screen.findByRole("group", {
			name: "Recent workout names",
		});
		expect(
			within(recent)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["pull", "Push", "Legs"]);

		await userEvent.click(within(recent).getByRole("button", { name: "Push" }));
		expect(screen.getByLabelText("Session Name")).toHaveValue("Push");
		expect(
			screen.queryByRole("group", { name: "Recent workout names" }),
		).not.toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — labels", () => {
	it("labels the session name, exercise name and set inputs", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		expect(screen.getByLabelText("Session Name")).toHaveAttribute(
			"type",
			"text",
		);

		expect(screen.getByLabelText("Exercise name")).toBeInTheDocument();
		expect(screen.getByLabelText(/set 1 weight/i)).toBeInTheDocument();
		expect(screen.getByLabelText(/set 1 reps/i)).toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — similar names prompt", () => {
	beforeEach(mockMatches);

	it("is a native <dialog> element", async () => {
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await typeExercise("Romanian Deadlift", { weight: "185", reps: "8" });
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		const check = await screen.findByRole("alertdialog", {
			name: /similar names/i,
		});
		expect(check.tagName).toBe("DIALOG");
	});
});

describe("WorkoutBuilderModal — haptics", () => {
	it("gives a success tap when the workout saves", async () => {
		api.post.mockResolvedValue({});
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() => expect(tapSuccess).toHaveBeenCalledTimes(1));
	});

	it("gives no tap when the save fails", async () => {
		api.post.mockRejectedValue({ response: { data: { message: "Nope" } } });
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await screen.findByText("Nope");
		expect(tapSuccess).not.toHaveBeenCalled();
	});
});

describe("WorkoutBuilderModal — runs and timed holds", () => {
	it("offers to log a name typed with numbers as Run, moving them into the set", async () => {
		api.post.mockResolvedValue({ data: {} });
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const input = screen.getByPlaceholderText(/exercise name/i);
		await userEvent.type(input, "Run 3 miles 27:44");
		await userEvent.tab();

		await userEvent.click(
			await screen.findByRole("button", { name: "Log as Run" }),
		);
		expect(input).toHaveValue("Run");
		expect(screen.getByLabelText("Set 1 distance")).toHaveValue(3);
		expect(screen.getByLabelText("Set 1 time")).toHaveValue("27:44");

		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith(
				"/workouts",
				expect.objectContaining({
					exercises: [
						{
							exerciseName: "Run",
							sets: [
								{
									setNumber: 1,
									reps: 0,
									weightLbs: 0,
									distanceMeters: 4828,
									durationSeconds: 1664,
								},
							],
						},
					],
				}),
			),
		);
	});

	it("logs an incline walk: a name typed with its time, then incline and speed", async () => {
		api.post.mockResolvedValue({ data: {} });
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		const input = screen.getByPlaceholderText(/exercise name/i);
		await userEvent.type(input, "Incline Walk 30 min");
		await userEvent.tab();
		await userEvent.click(
			await screen.findByRole("button", { name: "Log as Incline Walk" }),
		);
		expect(screen.getByLabelText("Set 1 time")).toHaveValue("30:00");
		await userEvent.type(screen.getByLabelText("Set 1 incline"), "12.5");
		await userEvent.type(screen.getByLabelText("Set 1 speed"), "3");
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exercises).toEqual([
			{
				exerciseName: "Incline Walk",
				sets: [
					{
						setNumber: 1,
						reps: 0,
						weightLbs: 0,
						distanceMeters: 2414,
						durationSeconds: 1800,
						inclinePercent: 12.5,
					},
				],
			},
		]);
	});

	it("suggestions say how often you've logged a name and what it logs", async () => {
		api.get.mockImplementation((url) => {
			if (url === "/workouts/exercise-names")
				return Promise.resolve({ data: ["Run", "Rows"] });
			if (url === "/workouts")
				return Promise.resolve({
					data: [1, 2].map((id) => ({
						id,
						sessionDate: `2026-12-0${id}`,
						exerciseSets: [
							{
								exerciseName: "Run",
								setNumber: 1,
								reps: 0,
								weightLbs: 0,
								distanceMeters: 4828,
								durationSeconds: 1664,
							},
							{ exerciseName: "Rows", setNumber: 1, reps: 8, weightLbs: 95 },
						],
					})),
				});
			return Promise.resolve({ data: [] });
		});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await waitFor(() => expect(api.get).toHaveBeenCalledWith("/workouts"));
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "R");

		const list = await screen.findByRole("listbox", {
			name: /exercise suggestions/i,
		});
		const [run, rows] = within(list).getAllByRole("option");
		expect(run).toHaveTextContent(/Distance · Used 2 times/);
		expect(rows).toHaveTextContent(/Used 2 times/);
		expect(rows).not.toHaveTextContent(/Distance|Time/);
	});
});

describe("WorkoutBuilderModal — in kg", () => {
	afterEach(() => useUnitStore.setState({ unit: "lbs" }));

	it("adds with only the ticked set, leaving last time's untouched sets out", async () => {
		useUnitStore.setState({ unit: "kg" });
		api.post.mockResolvedValue({ data: {} });
		api.get.mockImplementation((url) =>
			Promise.resolve({
				data:
					url === "/workouts"
						? [
								{
									id: 1,
									sessionDate: "2026-12-01",
									exerciseSets: [1, 2, 3].map((setNumber) => ({
										exerciseName: "Bench Press",
										setNumber,
										reps: 15,
										weightLbs: 45,
									})),
								},
							]
						: [],
			}),
		);
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.type(screen.getByLabelText("Exercise name"), "Bench Press");
		expect(await screen.findByLabelText("Set 3 weight")).toHaveValue(20.4);
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "22.25");
		await userEvent.click(screen.getByRole("button", { name: /^add$/i }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exercises[0].sets).toEqual([
			{ setNumber: 1, reps: 15, weightLbs: 49.05 },
		]);
	});
});

// Two past Push days; the newer one also has Lateral Raises.
const PUSH_DAYS = [
	{
		id: 1,
		sessionDate: "2026-12-01",
		sessionName: "Push",
		exerciseSets: [
			{ exerciseName: "Dips", setNumber: 1, reps: 10, weightLbs: 20 },
		],
	},
	{
		id: 2,
		sessionDate: "2026-12-08",
		sessionName: "push",
		exerciseSets: [
			{ exerciseName: "Bench Press", setNumber: 1, reps: 8, weightLbs: 185 },
			{ exerciseName: "Bench Press", setNumber: 2, reps: 6, weightLbs: 185 },
			{ exerciseName: "Lateral Raises", setNumber: 1, reps: 15, weightLbs: 20 },
		],
	},
];
const DAY = "2026-12-15";
const withPushDays = () =>
	api.get.mockImplementation((url) =>
		Promise.resolve({ data: url === "/workouts" ? PUSH_DAYS : [] }),
	);
const openSheet = (props) =>
	render(
		<WorkoutBuilderModal
			prefillDate={DAY}
			onClose={onClose}
			onSaved={onSaved}
			{...props}
		/>,
	);
const add = () => screen.getByRole("button", { name: /^add$/i });
const names = () =>
	screen.getAllByLabelText("Exercise name").map((input) => input.value);

describe("WorkoutBuilderModal — repeating a workout", () => {
	it("tapping a recent name loads the exercises from the last time, and saves only what's ticked", async () => {
		withPushDays();
		api.post.mockResolvedValue({ data: {} });
		openSheet();
		await userEvent.click(await screen.findByRole("button", { name: "push" }));
		expect(names()).toEqual(["Bench Press", "Lateral Raises"]);
		await userEvent.click(
			screen.getAllByRole("button", { name: "Log set 1" })[1],
		);
		await userEvent.click(add());
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1]).toEqual({
			sessionDate: DAY,
			sessionName: "push",
			exercises: [
				{
					exerciseName: "Lateral Raises",
					sets: [{ setNumber: 1, reps: 15, weightLbs: 20 }],
				},
			],
		});
	});

	it("Add with nothing ticked asks for a set instead of saving an empty workout", async () => {
		withPushDays();
		openSheet();
		await userEvent.click(await screen.findByRole("button", { name: "push" }));
		await userEvent.click(add());
		expect(await screen.findByText("Tick at least one set.")).toBeVisible();
		expect(api.post).not.toHaveBeenCalled();
	});

	it("+ Exercise adds one that wasn't there last time", async () => {
		withPushDays();
		openSheet();
		await userEvent.click(await screen.findByRole("button", { name: "push" }));
		await userEvent.click(screen.getByRole("button", { name: "+ Exercise" }));
		expect(names()).toEqual(["Bench Press", "Lateral Raises", ""]);
	});

	it("before typing, adding to a workout offers what's left from last time, then other recent lifts", async () => {
		withPushDays();
		openSheet({
			existingSession: {
				id: 9,
				sessionDate: DAY,
				sessionName: "Push",
				exerciseSets: [
					{
						exerciseName: "Bench Press",
						setNumber: 1,
						reps: 8,
						weightLbs: 185,
					},
				],
			},
		});
		await waitFor(() => expect(api.get).toHaveBeenCalledWith("/workouts"));
		await userEvent.click(screen.getByLabelText("Exercise name"));
		const options = await screen.findAllByRole("option");
		expect(options.map((o) => o.textContent)).toEqual([
			expect.stringContaining("Lateral Raises"),
			expect.stringContaining("Dips"),
		]);
		expect(screen.getByText("Left From Last Push")).toBeInTheDocument();
		await userEvent.click(options[0]);
		expect(names()).toEqual(["Lateral Raises"]);
	});
});

describe("WorkoutBuilderModal — not losing sets", () => {
	async function tickBench() {
		withPushDays();
		openSheet();
		await userEvent.click(await screen.findByRole("button", { name: "push" }));
		await userEvent.click(
			screen.getAllByRole("button", { name: "Log set 1" })[0],
		);
	}

	it("brings ticked sets back if the app closed without saving, but not after Discard", async () => {
		await tickBench();
		cleanup(); // the app was closed
		openSheet();
		expect(names()).toEqual(["Bench Press", "Lateral Raises"]);
		expect(
			screen.getAllByRole("button", { name: "Log set 1", pressed: true }),
		).toHaveLength(1);
		await userEvent.click(
			screen.getByRole("button", { name: "Discard Workout" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Discard" }));
		cleanup();
		openSheet();
		expect(names()).toEqual([""]);
	});
});

describe("WorkoutBuilderModal — changing your mind", () => {
	it("a set typed then cleared doesn't come back when it's reopened", async () => {
		openSheet();
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "135");
		await userEvent.clear(screen.getByLabelText("Set 1 weight"));
		await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onClose).toHaveBeenCalled();
		cleanup();
		openSheet();
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(null);
	});

	it("picking another recent name swaps the exercises you haven't ticked", async () => {
		api.get.mockImplementation((url) =>
			Promise.resolve({
				data:
					url === "/workouts"
						? [
								...PUSH_DAYS,
								{
									id: 3,
									sessionDate: "2026-12-10",
									sessionName: "Pull",
									exerciseSets: [
										{
											exerciseName: "Rows",
											setNumber: 1,
											reps: 8,
											weightLbs: 95,
										},
									],
								},
							]
						: [],
			}),
		);
		openSheet();
		await userEvent.click(await screen.findByRole("button", { name: "push" }));
		await userEvent.click(
			screen.getAllByRole("button", { name: "Log set 1" })[0],
		);
		await userEvent.clear(screen.getByLabelText("Session Name"));
		await userEvent.click(screen.getByRole("button", { name: "Pull" }));
		expect(names()).toEqual(["Bench Press", "Rows"]);
	});
});

describe("WorkoutBuilderModal — a weight that looks like a typo", () => {
	it("asks before saving, and Use fixes it", async () => {
		withPushDays();
		api.post.mockResolvedValue({ data: {} });
		openSheet();
		await userEvent.type(screen.getByLabelText("Exercise name"), "Bench Press");
		await userEvent.type(await screen.findByLabelText("Set 1 weight"), "1950");
		await userEvent.click(add());
		expect(screen.getByRole("alert")).toHaveTextContent("1,950 lbs");
		expect(api.post).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole("button", { name: "Use 195 lbs" }));
		await userEvent.click(add());
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exercises[0].sets[0].weightLbs).toBe(195);
	});
});

describe("WorkoutBuilderModal — closing keeps your sets", () => {
	const typeSet = () =>
		userEvent.type(screen.getByLabelText("Set 1 weight"), "135");
	const close = () =>
		userEvent.click(screen.getByRole("button", { name: "Close" }));

	it("Close and Escape close it without asking, and the sets are there next time", async () => {
		openSheet();
		await typeSet();
		await close();
		expect(onClose).toHaveBeenCalledTimes(1);
		cleanup();
		openSheet();
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(135);
		await userEvent.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledTimes(2);
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
	});

	it("does the same for an exercise added to a workout, apart from a new one", async () => {
		const existingSession = { id: 9, sessionDate: DAY, exerciseSets: [] };
		openSheet({ existingSession });
		await typeSet();
		await close();
		cleanup();
		openSheet();
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(null);
		cleanup();
		openSheet({ existingSession });
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(135);
		expect(
			screen.getByRole("button", { name: "Discard Exercise" }),
		).toBeInTheDocument();
	});

	it("Discard Workout asks first, then forgets the sets", async () => {
		openSheet();
		expect(
			screen.queryByRole("button", { name: "Discard Workout" }),
		).not.toBeInTheDocument();
		await typeSet();
		await userEvent.click(
			screen.getByRole("button", { name: "Discard Workout" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
		expect(onClose).not.toHaveBeenCalled();
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(135);
		await userEvent.click(
			screen.getByRole("button", { name: "Discard Workout" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Discard" }));
		expect(onClose).toHaveBeenCalledTimes(1);
		cleanup();
		openSheet();
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(null);
	});

	it("keeps each day's sets apart", async () => {
		openSheet({ prefillDate: "2026-12-01" });
		await typeSet();
		await close();
		cleanup();
		openSheet({ prefillDate: "2026-12-02" });
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(null);
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "95");
		await close();
		cleanup();
		openSheet({ prefillDate: "2026-12-01" });
		expect(screen.getByLabelText("Set 1 weight")).toHaveValue(135);
	});
});
