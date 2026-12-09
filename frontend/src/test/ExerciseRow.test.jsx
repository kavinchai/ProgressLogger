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

describe("ExerciseRow set pills", () => {
	it("shows a proper dash for a set with no reps", () => {
		render(
			<ExerciseRow name="Bench Press" weight={185} sets={[{ reps: null }]} />,
		);
		expect(screen.getByText("—")).toBeInTheDocument();
	});
});
