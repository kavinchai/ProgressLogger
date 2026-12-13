import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ExerciseRow from "../components/ExerciseRow";
import useUnitStore from "../store/unitStore";

const sets = [{ reps: 12 }, { reps: 10 }];

beforeEach(() => useUnitStore.setState({ unit: "lbs" }));

describe("ExerciseRow weight label", () => {
	it("shows the weight for a regular exercise", () => {
		render(<ExerciseRow name="Bench Press" weight={185} sets={sets} />);
		expect(screen.getByText("185 lbs")).toBeInTheDocument();
	});

	it("shows BW, not 0 lbs, for a bodyweight exercise", () => {
		render(<ExerciseRow name="Pull-ups" weight={NaN} sets={sets} bodyweight />);
		expect(screen.getByText("BW")).toBeInTheDocument();
		expect(screen.queryByText(/0 lbs/)).not.toBeInTheDocument();
	});

	it("shows the extra weight on top of body weight", () => {
		render(
			<ExerciseRow
				name="Dips"
				weight={NaN}
				sets={sets}
				bodyweight
				addedWeightLbs={25}
			/>,
		);
		expect(screen.getByText("BW + 25 lbs")).toBeInTheDocument();
	});
});

describe("ExerciseRow runs and holds", () => {
	it("shows a hold's added weight, then each set's time", () => {
		render(
			<ExerciseRow
				name="Plank"
				kind="time"
				sets={[
					{ id: 1, durationSeconds: 60, addedWeightLbs: 25 },
					{ id: 2, durationSeconds: 50, addedWeightLbs: 25 },
				]}
			/>,
		);
		expect(screen.getByText("+25 lbs")).toBeInTheDocument();
		expect(screen.getByText("1:00")).toBeInTheDocument();
		expect(screen.getByText("0:50")).toBeInTheDocument();
	});

	it("shows a run's distance and time, with its pace", () => {
		render(
			<ExerciseRow
				name="Run"
				kind="distance"
				sets={[{ id: 1, distanceMeters: 4828, durationSeconds: 1664 }]}
			/>,
		);
		expect(screen.getByText("9:15/mi")).toBeInTheDocument();
		expect(screen.getByText("3 mi · 27:44")).toBeInTheDocument();
	});
});

describe("ExerciseRow layout", () => {
	it("puts the weight in front of the set pills, so a long name can't split it", () => {
		const { container } = render(
			<ExerciseRow
				name="Cable Overhead Tricep Extension"
				weight={65}
				sets={[{ id: 1, reps: 4 }]}
			/>,
		);
		expect(container.querySelector(".status-row-title")).toHaveTextContent(
			/^Cable Overhead Tricep Extension$/,
		);
		expect(container.querySelector(".status-row-detail")).toHaveTextContent(
			/^65 lbs4$/,
		);
	});
});

describe("ExerciseRow set pills", () => {
	it("shows a proper dash for a set with no reps", () => {
		render(
			<ExerciseRow name="Bench Press" weight={185} sets={[{ reps: null }]} />,
		);
		expect(screen.getByText("—")).toBeInTheDocument();
	});
});
