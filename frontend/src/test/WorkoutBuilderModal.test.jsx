import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WorkoutBuilderModal from "../components/WorkoutBuilderModal";

vi.mock("../api", () => ({
	default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));
vi.mock("../components/WorkoutBuilderModal.css", () => ({}));
vi.mock("../components/Modal.css", () => ({}));
vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapDelete: vi.fn(),
}));

import api from "../api";
import { clearMatchCache } from "../utils/exerciseMatches";
import { tapSuccess } from "../native/haptics";

const onClose = vi.fn();
const onSaved = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
	clearMatchCache();
	localStorage.clear();
	api.get.mockImplementation((url) => {
		if (url === "/workouts/exercise-names")
			return Promise.resolve({ data: ["Bench Press", "Squat", "Deadlift"] });
		return Promise.resolve({ data: [] });
	});
});

describe("WorkoutBuilderModal — rendering", () => {
	it('renders "Log Workout" title', () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		expect(screen.getByText(/Log Workout/)).toBeInTheDocument();
	});

	it("has no date field: the workout goes on the day the sheet was opened for", () => {
		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.queryByLabelText("Date")).not.toBeInTheDocument();
	});

	it("the remove-exercise button is an icon with a name", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		const remove = screen.getByRole("button", { name: "Remove exercise" });
		expect(remove.querySelector("svg")).not.toBeNull();
		expect(remove).not.toHaveTextContent("×");
	});

	it("renders Session Name field", () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		expect(
			screen.getByPlaceholderText(/push, pull, legs/i),
		).toBeInTheDocument();
	});

	it("Cancel button calls onClose", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("WorkoutBuilderModal — exercise management", () => {
	it("[+ add exercise] button adds an exercise name input", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		expect(
			screen.queryByPlaceholderText(/exercise name/i),
		).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		expect(screen.getByPlaceholderText(/exercise name/i)).toBeInTheDocument();
	});

	it("each new exercise starts with one empty set row", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		// One weight input and one reps input — both empty
		const placeholders = screen.getAllByPlaceholderText("0");
		expect(placeholders).toHaveLength(2); // weight + reps for set 1
		expect(placeholders[0].value).toBe("");
		expect(placeholders[1].value).toBe("");
	});

	it("[x] next to exercise removes the entire exercise block", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		expect(screen.getByPlaceholderText(/exercise name/i)).toBeInTheDocument();

		// The exercise's [x] is the only one; sets have no remove button
		const xButtons = screen.getAllByRole("button", { name: "Remove exercise" });
		await userEvent.click(xButtons[0]); // exercise [x]
		expect(
			screen.queryByPlaceholderText(/exercise name/i),
		).not.toBeInTheDocument();
	});

	it("[+ set] adds a second set row to an exercise", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		// Each set row has its own ✓ button
		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(1);

		await userEvent.click(screen.getByRole("button", { name: /\+ set/i }));

		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(2);
	});
});

describe("WorkoutBuilderModal — lifts only", () => {
	it("has no Run / Timed exercise types or cardio fields", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		for (const name of [
			/^lifting$/i,
			/^timed$/i,
			/^run$/i,
			/\+ run/i,
			/\+ timed/i,
		])
			expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
		expect(screen.queryByText(/distance/i)).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: /\+ set/i })).toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — autocomplete suggestions", () => {
	it("shows suggestions matching the typed exercise name", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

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
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "Sq");

		await waitFor(() => expect(screen.getByText("Squat")).toBeInTheDocument());
		await userEvent.click(screen.getByText("Squat"));

		expect(screen.getByDisplayValue("Squat")).toBeInTheDocument();
	});

	it("suggestions disappear after selecting one", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		await userEvent.type(screen.getByPlaceholderText(/exercise name/i), "Sq");

		await waitFor(() => expect(screen.getByText("Squat")).toBeInTheDocument());
		await userEvent.click(screen.getByText("Squat"));

		// Suggestions should no longer be visible
		expect(screen.queryByText("Deadlift")).not.toBeInTheDocument();
	});

	it("shows no suggestions when input is empty", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));

		await waitFor(() =>
			expect(api.get).toHaveBeenCalledWith("/workouts/exercise-names"),
		);
		// Focus the input without typing
		await userEvent.click(screen.getByPlaceholderText(/exercise name/i));

		// None of the known exercises should appear as suggestions
		expect(screen.queryByText("Bench Press")).not.toBeInTheDocument();
		expect(screen.queryByText("Squat")).not.toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — editing an existing session", () => {
	const existingSession = {
		id: 10,
		sessionDate: "2026-01-05",
		sessionName: "Push",
		exerciseSets: [
			{
				id: 1,
				exerciseName: "Bench Press",
				setNumber: 1,
				reps: 8,
				weightLbs: 135,
			},
			{
				id: 2,
				exerciseName: "Bench Press",
				setNumber: 2,
				reps: 6,
				weightLbs: 140,
			},
		],
	};

	it("renders edit title and pre-fills session fields", () => {
		render(
			<WorkoutBuilderModal
				existingSession={existingSession}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		expect(screen.getByText(/Edit Workout/)).toBeInTheDocument();
		expect(screen.getByDisplayValue("Push")).toBeInTheDocument();
		expect(screen.getByDisplayValue("Bench Press")).toBeInTheDocument();
		expect(screen.getByDisplayValue("135")).toBeInTheDocument();
		expect(screen.getByDisplayValue("140")).toBeInTheDocument();
	});

	it("can open with a blank exercise appended for quick add", () => {
		render(
			<WorkoutBuilderModal
				existingSession={existingSession}
				appendBlankExercise
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		expect(screen.getByDisplayValue("Bench Press")).toBeInTheDocument();
		const nameInputs = screen.getAllByPlaceholderText(/exercise name/i);
		expect(nameInputs).toHaveLength(2);
		expect(nameInputs[1]).toHaveValue("");
	});

	it("submits edited sessions with PUT instead of creating another session", async () => {
		api.put.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				existingSession={existingSession}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() => {
			expect(api.put).toHaveBeenCalledWith("/workouts/10", {
				sessionDate: "2026-01-05",
				sessionName: "Push",
				exercises: [
					{
						exerciseName: "Bench Press",
						sets: [
							{ setNumber: 1, reps: 8, weightLbs: 135 },
							{ setNumber: 2, reps: 6, weightLbs: 140 },
						],
					},
				],
			});
			expect(api.post).not.toHaveBeenCalledWith("/workouts", expect.anything());
		});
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
		await userEvent.type(
			screen.getByPlaceholderText(/push, pull, legs/i),
			"Push",
		);

		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		await userEvent.type(
			screen.getByPlaceholderText(/exercise name/i),
			"Bench Press",
		);

		const inputs = screen.getAllByPlaceholderText("0");
		await userEvent.type(inputs[0], "135"); // weight
		await userEvent.type(inputs[1], "8"); // reps

		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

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

	it("submits multiple exercises each with their own sets", async () => {
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);

		// Add first exercise
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		const exerciseInputs = screen.getAllByPlaceholderText(/exercise name/i);
		await userEvent.type(exerciseInputs[0], "Bench Press");
		let inputs = screen.getAllByPlaceholderText("0");
		await userEvent.type(inputs[0], "135");
		await userEvent.type(inputs[1], "8");

		// Add second exercise
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		const exerciseInputs2 = screen.getAllByPlaceholderText(/exercise name/i);
		await userEvent.type(exerciseInputs2[1], "Squat");
		inputs = screen.getAllByPlaceholderText("0");
		await userEvent.type(inputs[2], "225"); // second exercise weight
		await userEvent.type(inputs[3], "5"); // second exercise reps

		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/workouts", {
				sessionDate: "2026-01-05",
				sessionName: null, // empty session name is coerced to null by the component
				exercises: [
					{
						exerciseName: "Bench Press",
						sets: [{ setNumber: 1, reps: 8, weightLbs: 135 }],
					},
					{
						exerciseName: "Squat",
						sets: [{ setNumber: 1, reps: 5, weightLbs: 225 }],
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

		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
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

		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith(
				"/workouts",
				expect.objectContaining({
					exercises: [],
				}),
			);
		});
	});

	it("filters out exercises with empty names from the payload", async () => {
		api.post.mockResolvedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
		// Leave exercise name empty and submit
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() =>
			expect(screen.getByText(/validation error/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
	});

	it("shows fallback error message when response has no message", async () => {
		api.post.mockRejectedValue({});

		render(
			<WorkoutBuilderModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() =>
			expect(screen.getByText(/failed to save/i)).toBeInTheDocument(),
		);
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
	await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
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
		expect(option).toHaveTextContent(/you · 31 sessions/);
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

	it("Keep saves the typed name and doesn't ask about it again", async () => {
		const { unmount } = render(
			<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />,
		);
		await typeExercise("Lat Pull Down");
		await userEvent.click(
			await screen.findByRole("button", { name: /keep .lat pull down./i }),
		);
		expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
		unmount();

		api.post.mockResolvedValue({});
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		await typeExercise("Lat Pull Down");
		// Save waits for the lookup, so this proves the kept name isn't flagged.
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() => expect(api.post).toHaveBeenCalled());
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(screen.queryByText(/did you mean/i)).not.toBeInTheDocument();
	});
});

describe("WorkoutBuilderModal — labels", () => {
	it("labels the session name, exercise name and set inputs", async () => {
		render(<WorkoutBuilderModal onClose={onClose} onSaved={onSaved} />);
		expect(screen.getByLabelText("Session Name")).toHaveAttribute(
			"type",
			"text",
		);

		await userEvent.click(screen.getByRole("button", { name: /\+ exercise/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
		await screen.findByText("Nope");
		expect(tapSuccess).not.toHaveBeenCalled();
	});
});
