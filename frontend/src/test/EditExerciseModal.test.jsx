import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EditExerciseModal from "../components/EditExerciseModal";

vi.mock("../api", () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
vi.mock("../components/WorkoutBuilderModal.css", () => ({}));
vi.mock("../components/Modal.css", () => ({}));
vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapDelete: vi.fn(),
}));

import api from "../api";
import { tapDelete, tapSuccess } from "../native/haptics";

const onClose = vi.fn();
const onSaved = vi.fn();

const SESSION_ID = 10;
const EXERCISE_NAME = "Bench Press";
const EXERCISE_SETS = [
	{ id: 1, setNumber: 1, reps: 8, weightLbs: 135 },
	{ id: 2, setNumber: 2, reps: 8, weightLbs: 135 },
];

beforeEach(() => {
	vi.clearAllMocks();
});

describe("EditExerciseModal", () => {
	it("pre-fills weight and reps from existing sets", () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		// Both sets have weight 135 and reps 8
		const weightInputs = screen.getAllByDisplayValue("135");
		expect(weightInputs).toHaveLength(2);
		const repInputs = screen.getAllByDisplayValue("8");
		expect(repInputs).toHaveLength(2);
	});

	it("[+ set] button adds a new set row", async () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(2);

		await userEvent.click(screen.getByRole("button", { name: "+ Set" }));

		expect(screen.getAllByRole("button", { name: /^Log set/ })).toHaveLength(3);
	});

	it("Done with nothing changed closes without saving", async () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(api.post).not.toHaveBeenCalled();
	});

	it("tapping out of a changed field saves the sets to /workouts/{sessionId}/exercises", async () => {
		api.post.mockResolvedValue({});

		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.clear(screen.getByLabelText("Set 2 reps"));
		await userEvent.type(screen.getByLabelText("Set 2 reps"), "6");
		await userEvent.click(document.body);

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith(
				`/workouts/${SESSION_ID}/exercises`,
				{
					exerciseName: EXERCISE_NAME,
					sets: [
						{ setNumber: 1, reps: 8, weightLbs: 135 },
						{ setNumber: 2, reps: 6, weightLbs: 135 },
					],
				},
			);
			expect(onSaved).toHaveBeenCalledTimes(1);
		});
		expect(onClose).not.toHaveBeenCalled();
	});

	it("shows the error and stays open when saving fails", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Session not found" } },
		});

		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.clear(screen.getByLabelText("Set 1 reps"));
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "10");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(screen.getByText(/session not found/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	it("[delete exercise] calls DELETE with exercise name as query param", async () => {
		api.delete.mockResolvedValue({});

		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(
			screen.getByRole("button", { name: /delete exercise/i }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /confirm delete/i }),
		);

		await waitFor(() => {
			expect(api.delete).toHaveBeenCalledWith(
				`/workouts/${SESSION_ID}/exercises`,
				{
					params: { name: EXERCISE_NAME },
				},
			);
			expect(onSaved).toHaveBeenCalledTimes(1);
		});
	});

	it("[delete exercise] shows error on failure", async () => {
		api.delete.mockRejectedValue({
			response: { data: { message: "Cannot delete" } },
		});

		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(
			screen.getByRole("button", { name: /delete exercise/i }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /confirm delete/i }),
		);

		await waitFor(() =>
			expect(screen.getByText(/cannot delete/i)).toBeInTheDocument(),
		);
	});
});

describe("EditExerciseModal — double submit", () => {
	it("sends one request when the form is submitted again while saving", async () => {
		api.post.mockReturnValue(new Promise(() => {}));
		const { container } = render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		fireEvent.change(screen.getByLabelText("Set 1 reps"), {
			target: { value: "10" },
		});
		const form = container.querySelector("form");
		fireEvent.submit(form);
		fireEvent.submit(form);
		await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
		await new Promise((r) => setTimeout(r, 0));
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe("EditExerciseModal — haptics", () => {
	function renderModal() {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
	}

	it("gives a success tap when the exercise saves", async () => {
		api.post.mockResolvedValue({});
		renderModal();
		await userEvent.clear(screen.getByLabelText("Set 1 reps"));
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "10");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(tapSuccess).toHaveBeenCalledTimes(1));
	});

	it("gives a firm tap when the exercise is deleted", async () => {
		api.delete.mockResolvedValue({});
		renderModal();
		await userEvent.click(
			screen.getByRole("button", { name: /delete exercise/i }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /confirm delete/i }),
		);
		await waitFor(() => expect(tapDelete).toHaveBeenCalledTimes(1));
		expect(tapSuccess).not.toHaveBeenCalled();
	});
});

describe("EditExerciseModal — ticked sets", () => {
	const renderModal = (props = {}) =>
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
				{...props}
			/>,
		);

	it("saves only the ticked sets, renumbered from 1", async () => {
		api.post.mockResolvedValue({ data: {} });
		renderModal();
		await userEvent.click(screen.getByRole("button", { name: "Log set 1" }));
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		const [, body] = api.post.mock.calls[0];
		expect(body.sets).toEqual([{ setNumber: 1, reps: 8, weightLbs: 135 }]);
	});

	it("with no set ticked there's nothing to save: Done closes and leaves it as it was", async () => {
		renderModal();
		fireEvent.click(screen.getByRole("button", { name: "Log set 1" }));
		fireEvent.click(screen.getByRole("button", { name: "Log set 2" }));
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(api.post).not.toHaveBeenCalled();
	});

	it("shows last time's sets passed in by the page", () => {
		renderModal({
			lastSets: [{ setNumber: 1, reps: 6, weightLbs: 125 }],
		});
		expect(screen.getByText("125 × 6")).toBeInTheDocument();
	});
});

describe("EditExerciseModal — a weight that looks like a typo", () => {
	it("isn't saved, and the sheet stays open, until it's kept or fixed", async () => {
		api.post.mockResolvedValue({});
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				workouts={[
					{
						id: SESSION_ID,
						exerciseSets: EXERCISE_SETS.map((s) => ({
							...s,
							exerciseName: EXERCISE_NAME,
						})),
					},
				]}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		const weight = screen.getByLabelText("Set 1 weight");
		await userEvent.clear(weight);
		await userEvent.type(weight, "1350");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(api.post).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
		await userEvent.click(
			screen.getByRole("button", { name: "Keep 1,350 lbs" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.post.mock.calls.at(-1)[1].sets[0].weightLbs).toBe(1350);
	});
});

describe("EditExerciseModal — opened with sets not logged yet", () => {
	it("Done saves them with nothing typed", async () => {
		api.post.mockResolvedValue({});
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				unsaved
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].sets).toHaveLength(2);
	});
});

describe("EditExerciseModal — renaming", () => {
	const session = (id, ...names) => ({
		id,
		sessionDate: "2026-12-0" + (id - 9),
		exerciseSets: names.map((exerciseName) => ({
			exerciseName,
			...EXERCISE_SETS[0],
		})),
	});

	async function renameTo(
		name,
		workouts = [session(SESSION_ID, "Bench Press")],
	) {
		api.post.mockResolvedValue({});
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				workouts={workouts}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(
			screen.getByRole("button", { name: "Rename Exercise" }),
		);
		const field = screen.getByLabelText("Exercise name");
		expect(field).toHaveFocus();
		await userEvent.clear(field);
		if (name) await userEvent.type(field, name);
	}
	const done = () =>
		userEvent.click(screen.getByRole("button", { name: "Done" }));

	it("saves the new name with the same sets, and later changes under it", async () => {
		await renameTo("Incline Bench{Enter}");
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith(
				`/workouts/${SESSION_ID}/exercises`,
				{
					exerciseName: "Incline Bench",
					renamedFrom: "Bench Press",
					sets: [
						{ setNumber: 1, reps: 8, weightLbs: 135 },
						{ setNumber: 2, reps: 8, weightLbs: 135 },
					],
				},
			),
		);
		await userEvent.clear(screen.getByLabelText("Set 1 reps"));
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "10");
		await done();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.post).toHaveBeenCalledTimes(2);
		expect(api.post.mock.calls[1][1]).toMatchObject({
			exerciseName: "Incline Bench",
			sets: [{ reps: 10 }, { reps: 8 }],
		});
		expect(api.post.mock.calls[1][1]).not.toHaveProperty("renamedFrom");
	});

	it("uses the name a lift is already saved under on another day, and says so", async () => {
		await renameTo("squat", [
			session(SESSION_ID, "Bench Press"),
			session(11, "Squats"),
		]);
		expect(screen.getByText(/saves as “squats”/i)).toBeInTheDocument();
		await done();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.post.mock.calls[0][1].exerciseName).toBe("Squats");
	});

	it("won't take the name of another exercise in the workout", async () => {
		await renameTo("Squats", [session(SESSION_ID, "Bench Press", "Squats")]);
		await done();
		expect(
			await screen.findByText("This workout already has Squats."),
		).toBeInTheDocument();
		expect(api.post).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	it("an empty name keeps the old one", async () => {
		await renameTo("");
		await done();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		for (const [, body] of api.post.mock.calls)
			expect(body).not.toHaveProperty("renamedFrom");
	});

	it("renames a lift saved under an old spelling from that spelling", async () => {
		api.post.mockResolvedValue({});
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName="Lateral Raises"
				exerciseSets={[{ ...EXERCISE_SETS[0], exerciseName: "Lat Raises" }]}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(
			screen.getByRole("button", { name: "Rename Exercise" }),
		);
		const field = screen.getByLabelText("Exercise name");
		await userEvent.clear(field);
		await userEvent.type(field, "Cable Raises{Enter}");
		await waitFor(() =>
			expect(api.post.mock.calls[0]?.[1]).toMatchObject({
				exerciseName: "Cable Raises",
				renamedFrom: "Lat Raises",
			}),
		);
	});

	it("deletes it under its new name", async () => {
		api.delete.mockResolvedValue({});
		await renameTo("Incline Bench");
		await userEvent.click(
			screen.getByRole("button", { name: "Delete Exercise" }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: "Confirm Delete" }),
		);
		await screen.findByText("Exercise deleted.");
		expect(api.delete).toHaveBeenCalledWith(
			`/workouts/${SESSION_ID}/exercises`,
			{ params: { name: "Incline Bench" } },
		);
	});
});
