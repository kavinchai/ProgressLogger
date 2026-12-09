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
	it("renders exercise name in the title", () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByText(/Bench Press/)).toBeInTheDocument();
	});

	it("renders all existing sets", () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByLabelText("Set 1 weight")).toBeInTheDocument();
		expect(screen.getByLabelText("Set 2 weight")).toBeInTheDocument();
	});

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

	it("Cancel button calls onClose", async () => {
		render(
			<EditExerciseModal
				sessionId={SESSION_ID}
				exerciseName={EXERCISE_NAME}
				exerciseSets={EXERCISE_SETS}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("Save submits correct payload to /workouts/{sessionId}/exercises", async () => {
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith(
				`/workouts/${SESSION_ID}/exercises`,
				{
					exerciseName: EXERCISE_NAME,
					sets: [
						{ setNumber: 1, reps: 8, weightLbs: 135 },
						{ setNumber: 2, reps: 8, weightLbs: 135 },
					],
				},
			);
			expect(onSaved).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	it("Save shows error on failure", async () => {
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

		await waitFor(() =>
			expect(screen.getByText(/session not found/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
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
	it("sends one request when the form is submitted again while saving", () => {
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
		const form = container.querySelector("form");
		fireEvent.submit(form);
		fireEvent.submit(form);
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
		await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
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
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(api.post).toHaveBeenCalled());
		const [, body] = api.post.mock.calls[0];
		expect(body.sets).toEqual([{ setNumber: 1, reps: 8, weightLbs: 135 }]);
	});

	it("with no set ticked, says so instead of saving", async () => {
		renderModal();
		await userEvent.click(screen.getByRole("button", { name: "Log set 1" }));
		await userEvent.click(screen.getByRole("button", { name: "Log set 2" }));
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(
			screen.getByText("Tick at least one set, or delete this exercise."),
		).toBeInTheDocument();
		expect(api.post).not.toHaveBeenCalled();
	});

	it("shows last time's sets passed in by the page", () => {
		renderModal({
			lastSets: [{ setNumber: 1, reps: 6, weightLbs: 125 }],
		});
		expect(screen.getByText("125 × 6")).toBeInTheDocument();
	});
});
