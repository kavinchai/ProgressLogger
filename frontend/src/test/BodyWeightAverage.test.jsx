import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BodyWeightAverage from "../components/BodyWeightAverage";
import useUnitStore from "../store/unitStore";
import { addDays, localDateStr } from "../utils/date";

const mockWeights = vi.fn();
vi.mock("../hooks/useWeightLog", () => ({
	default: () => ({ data: mockWeights(), refetch: vi.fn() }),
}));
vi.mock("../components/WeightModal", () => ({
	default: ({ prefillDate }) => (
		<div data-testid="weight-modal">{prefillDate}</div>
	),
}));
vi.mock("../components/BodyWeightAverage.css", () => ({}));

const today = localDateStr(new Date());

beforeEach(() => useUnitStore.setState({ unit: "lbs" }));

describe("BodyWeightAverage", () => {
	it("shows the average of the last 7 days, how many weigh-ins and the dates", () => {
		mockWeights.mockReturnValue([
			{ logDate: addDays(today, -7), weightLbs: 190 }, // too old
			{ logDate: addDays(today, -6), weightLbs: 173 },
			{ logDate: addDays(today, -3), weightLbs: 172 },
			{ logDate: today, weightLbs: 171 },
		]);
		render(<BodyWeightAverage />);
		const section = screen.getByRole("region", {
			name: "Body Weight · 7-Day Average",
		});
		expect(section).toHaveTextContent("172 lbs");
		expect(section).toHaveTextContent("From 3 weigh-ins");
	});

	it("with one weigh-in in those days, shows that weight", () => {
		mockWeights.mockReturnValue([
			{ logDate: addDays(today, -20), weightLbs: 180 },
			{ logDate: today, weightLbs: 172 },
		]);
		render(<BodyWeightAverage />);
		expect(screen.getByRole("region")).toHaveTextContent("172 lbs");
		expect(screen.getByRole("region")).toHaveTextContent(
			"From 1 weigh-in · today",
		);
	});

	it("follows the kg setting", () => {
		useUnitStore.setState({ unit: "kg" });
		mockWeights.mockReturnValue([{ logDate: today, weightLbs: 172.32 }]);
		render(<BodyWeightAverage />);
		expect(screen.getByRole("region")).toHaveTextContent("78.2 kg");
	});

	it("with nothing in the last 7 days, says so and offers to log a weight", async () => {
		mockWeights.mockReturnValue([
			{ logDate: addDays(today, -20), weightLbs: 180 },
		]);
		render(<BodyWeightAverage />);
		expect(screen.getByRole("region")).toHaveTextContent(
			"No weigh-ins in the last 7 days",
		);
		expect(screen.queryByText(/180/)).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Log Weight" }));
		expect(screen.getByTestId("weight-modal")).toHaveTextContent(today);
	});

	it("shows the last 7 days with a dot on each day that has a weigh-in", () => {
		mockWeights.mockReturnValue([
			{ logDate: addDays(today, -7), weightLbs: 190 }, // too old
			{ logDate: addDays(today, -6), weightLbs: 173 },
			{ logDate: addDays(today, -3), weightLbs: 172 },
			{ logDate: today, weightLbs: 171 },
		]);
		render(<BodyWeightAverage />);
		const days = within(
			screen.getByRole("list", { name: "Weigh-ins in the last 7 days" }),
		).getAllByRole("listitem");
		expect(days).toHaveLength(7);
		expect(days.map((d) => d.textContent)).toEqual(
			[-6, -5, -4, -3, -2, -1, 0].map((n) =>
				String(Number(addDays(today, n).slice(8))),
			),
		);
		const weighed = days.map((d) => d.classList.contains("bw-day--logged"));
		expect(weighed).toEqual([true, false, false, true, false, false, true]);
		expect(days[3]).toHaveAccessibleName(/172 lbs/);
	});
});
