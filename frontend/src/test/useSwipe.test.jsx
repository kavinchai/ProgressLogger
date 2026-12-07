import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../native/haptics", () => ({
	tapLight: vi.fn(),
	tapSelection: vi.fn(),
}));

import useSwipe from "../hooks/useSwipe";
import { tapLight, tapSelection } from "../native/haptics";

function Pager(props) {
	return (
		<div data-testid="pager" {...useSwipe(props)}>
			page
		</div>
	);
}

// A horizontal drag: `points` are [x, ms] pairs after a start at x = 200.
function drag(points) {
	const el = screen.getByTestId("pager");
	let now = 1000;
	vi.setSystemTime(now);
	fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 300 }] });
	let x = 200;
	for (const [px, ms] of points) {
		now += ms;
		vi.setSystemTime(now);
		x = px;
		fireEvent.touchMove(el, { touches: [{ clientX: x, clientY: 300 }] });
	}
	fireEvent.touchEnd(el, { changedTouches: [{ clientX: x, clientY: 300 }] });
	act(() => vi.runAllTimers());
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	window.matchMedia = vi.fn(() => ({ matches: false }));
});

afterEach(() => {
	vi.useRealTimers();
	delete window.matchMedia;
});

describe("useSwipe — flick", () => {
	it("a long drag changes the page", () => {
		const onLeft = vi.fn();
		render(<Pager onLeft={onLeft} />);
		drag([
			[180, 100],
			[120, 200],
		]);
		expect(onLeft).toHaveBeenCalledTimes(1);
	});

	it("a quick short flick changes the page", () => {
		const onLeft = vi.fn();
		render(<Pager onLeft={onLeft} />);
		drag([
			[188, 16],
			[172, 16],
		]);
		expect(onLeft).toHaveBeenCalledTimes(1);
	});

	it("a slow short drag springs back", () => {
		const onLeft = vi.fn();
		render(<Pager onLeft={onLeft} />);
		drag([
			[188, 200],
			[172, 300],
		]);
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("a tiny quick twitch doesn't count", () => {
		const onRight = vi.fn();
		render(<Pager onRight={onRight} />);
		drag([
			[206, 8],
			[212, 8],
		]);
		expect(onRight).not.toHaveBeenCalled();
	});
});

describe("useSwipe — haptics", () => {
	it("a light tap when the page changes", () => {
		render(<Pager onLeft={() => {}} />);
		drag([
			[180, 100],
			[120, 200],
		]);
		expect(tapLight).toHaveBeenCalledTimes(1);
	});

	it("a tick at the edge when there's no page that way", () => {
		const onLeft = vi.fn();
		render(<Pager onLeft={onLeft} canLeft={false} />);
		drag([
			[180, 100],
			[120, 200],
		]);
		expect(onLeft).not.toHaveBeenCalled();
		expect(tapLight).not.toHaveBeenCalled();
		expect(tapSelection).toHaveBeenCalledTimes(1);
	});

	it("no haptics when the drag springs back", () => {
		render(<Pager onLeft={() => {}} />);
		drag([[185, 300]]);
		expect(tapLight).not.toHaveBeenCalled();
		expect(tapSelection).not.toHaveBeenCalled();
	});
});
