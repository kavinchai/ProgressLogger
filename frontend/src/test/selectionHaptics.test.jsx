import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../native/haptics", () => ({ tapSelection: vi.fn() }));
vi.mock("../components/ios/ios.css", () => ({}));

import { SegmentedControl, Switch } from "../components/ios/Ios";
import { tapSelection } from "../native/haptics";

beforeEach(() => vi.clearAllMocks());

describe("selection ticks", () => {
	it("a segmented control ticks when you pick another segment", async () => {
		const onChange = vi.fn();
		render(
			<SegmentedControl
				label="Range"
				options={[
					{ value: "w", label: "Week" },
					{ value: "m", label: "Month" },
				]}
				value="w"
				onChange={onChange}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Month" }));
		expect(onChange).toHaveBeenCalledWith("m");
		expect(tapSelection).toHaveBeenCalledTimes(1);
	});

	it("tapping the segment that's already chosen doesn't tick", async () => {
		render(
			<SegmentedControl
				label="Range"
				options={[
					{ value: "w", label: "Week" },
					{ value: "m", label: "Month" },
				]}
				value="w"
				onChange={() => {}}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Week" }));
		expect(tapSelection).not.toHaveBeenCalled();
	});

	it("a switch ticks when flipped", async () => {
		const onChange = vi.fn();
		render(<Switch label="Skipped" checked={false} onChange={onChange} />);
		await userEvent.click(screen.getByRole("switch", { name: "Skipped" }));
		expect(onChange).toHaveBeenCalledWith(true);
		expect(tapSelection).toHaveBeenCalledTimes(1);
	});
});
