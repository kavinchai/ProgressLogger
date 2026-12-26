import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../native/haptics", () => ({
	tapLight: vi.fn(),
	tapSelection: vi.fn(),
}));

import useSwipe from "../hooks/useSwipe";
import Modal from "../components/Modal";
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

describe("useSwipe — touches that aren't a page swipe", () => {
	it("goes back in place when iOS takes over the touch (leaving the app)", () => {
		const onLeft = vi.fn();
		render(<Pager onLeft={onLeft} />);
		const el = screen.getByTestId("pager");
		fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 300 }] });
		fireEvent.touchMove(el, { touches: [{ clientX: 80, clientY: 300 }] });
		expect(el.style.transform).toBe("translateX(-120px)");
		fireEvent.touchCancel(el, {
			changedTouches: [{ clientX: 80, clientY: 300 }],
		});
		act(() => vi.runAllTimers());
		expect(el.style.transform).toBe("");
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("leaves the page still when the swipe is on a sheet over it", () => {
		const onLeft = vi.fn();
		const SheetPager = (props) => (
			<div data-testid="pager" {...useSwipe(props)}>
				<Modal title="Weight" onClose={() => {}}>
					sheet
				</Modal>
			</div>
		);
		render(<SheetPager onLeft={onLeft} />);
		const sheet = screen.getByText("sheet");
		fireEvent.touchStart(sheet, { touches: [{ clientX: 200, clientY: 300 }] });
		fireEvent.touchMove(sheet, { touches: [{ clientX: 80, clientY: 300 }] });
		expect(screen.getByTestId("pager").style.transform).toBe("");
		fireEvent.touchEnd(sheet, {
			changedTouches: [{ clientX: 80, clientY: 300 }],
		});
		act(() => vi.runAllTimers());
		expect(onLeft).not.toHaveBeenCalled();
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

describe("useSwipe — mouse, keyboard and trackpad on the website", () => {
	function PagerWithButton(props) {
		return (
			<div data-testid="pager" {...useSwipe(props)}>
				<button type="button" onClick={props.onPick}>
					day
				</button>
				<input aria-label="box" />
			</div>
		);
	}

	// Like a browser, a click follows the mouseup on the element pressed.
	function mouseDrag(el, toX) {
		const mouse = { pointerType: "mouse", button: 0, clientY: 300 };
		fireEvent.pointerDown(el, { ...mouse, clientX: 200 });
		fireEvent.pointerMove(window, { ...mouse, clientX: (200 + toX) / 2 });
		fireEvent.pointerMove(window, { ...mouse, clientX: toX });
		fireEvent.pointerUp(window, { ...mouse, clientX: toX });
		fireEvent.click(el);
		act(() => vi.runAllTimers());
	}

	const key = (k, target = document.body) => {
		fireEvent.keyDown(target, { key: k });
		act(() => vi.runAllTimers());
	};

	const wheel = (deltaX, deltaY = 0) =>
		fireEvent.wheel(screen.getByTestId("pager"), { deltaX, deltaY });

	afterEach(() => document.documentElement.classList.remove("ios-app"));

	it("click and drag left goes forward, right goes back", () => {
		const onLeft = vi.fn();
		const onRight = vi.fn();
		render(<PagerWithButton onLeft={onLeft} onRight={onRight} />);
		mouseDrag(screen.getByTestId("pager"), 80);
		expect(onLeft).toHaveBeenCalledTimes(1);
		mouseDrag(screen.getByTestId("pager"), 320);
		expect(onRight).toHaveBeenCalledTimes(1);
	});

	it("a drag that starts on a day doesn't also pick it, a plain click does", () => {
		const onLeft = vi.fn();
		const onPick = vi.fn();
		render(<PagerWithButton onLeft={onLeft} onPick={onPick} />);
		const day = screen.getByRole("button", { name: "day" });
		mouseDrag(day, 80);
		expect(onLeft).toHaveBeenCalledTimes(1);
		expect(onPick).not.toHaveBeenCalled();
		fireEvent.click(day);
		expect(onPick).toHaveBeenCalledTimes(1);
	});

	it("a short mouse drag springs back", () => {
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} />);
		mouseDrag(screen.getByTestId("pager"), 185);
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("← and → change the page", () => {
		const onLeft = vi.fn();
		const onRight = vi.fn();
		render(<PagerWithButton onLeft={onLeft} onRight={onRight} />);
		key("ArrowRight");
		expect(onLeft).toHaveBeenCalledTimes(1);
		key("ArrowLeft");
		expect(onRight).toHaveBeenCalledTimes(1);
	});

	it("keys: false leaves the arrow keys to another pager", () => {
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} keys={false} />);
		key("ArrowRight");
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("arrow keys stop at the edge", () => {
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} canLeft={false} />);
		key("ArrowRight");
		expect(onLeft).not.toHaveBeenCalled();
		expect(tapSelection).not.toHaveBeenCalled();
	});

	it("arrow keys do nothing while typing in a box or with a sheet open", () => {
		const onLeft = vi.fn();
		render(
			<>
				<PagerWithButton onLeft={onLeft} />
				<div role="dialog">sheet</div>
			</>,
		);
		key("ArrowRight");
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("arrow keys and trackpad swipes leave the page still behind a real sheet", () => {
		const onLeft = vi.fn();
		const SheetPager = (props) => (
			<div data-testid="pager" {...useSwipe(props)}>
				<Modal title="Weight" onClose={() => {}}>
					sheet
				</Modal>
			</div>
		);
		render(<SheetPager onLeft={onLeft} />);
		key("ArrowRight");
		for (let i = 0; i < 10; i++)
			fireEvent.wheel(screen.getByText("sheet"), { deltaX: 20 });
		act(() => vi.runAllTimers());
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("a row that scrolls sideways keeps its own swipes", () => {
		const onLeft = vi.fn();
		const RowPager = (props) => (
			<div data-testid="pager" {...useSwipe(props)}>
				<div data-no-page-swipe>row</div>
			</div>
		);
		render(<RowPager onLeft={onLeft} />);
		const row = screen.getByText("row");
		fireEvent.touchStart(row, { touches: [{ clientX: 200, clientY: 300 }] });
		fireEvent.touchMove(row, { touches: [{ clientX: 80, clientY: 300 }] });
		fireEvent.touchEnd(row, {
			changedTouches: [{ clientX: 80, clientY: 300 }],
		});
		for (let i = 0; i < 10; i++) fireEvent.wheel(row, { deltaX: 20 });
		act(() => vi.runAllTimers());
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("arrow keys in a text box move the cursor, not the page", () => {
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} />);
		key("ArrowRight", screen.getByLabelText("box"));
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("a sideways two-finger swipe pages once per gesture", () => {
		const onLeft = vi.fn();
		const onRight = vi.fn();
		render(<PagerWithButton onLeft={onLeft} onRight={onRight} />);
		for (let i = 0; i < 10; i++) wheel(20);
		act(() => vi.runAllTimers());
		expect(onLeft).toHaveBeenCalledTimes(1);
		for (let i = 0; i < 10; i++) wheel(-20);
		act(() => vi.runAllTimers());
		expect(onRight).toHaveBeenCalledTimes(1);
	});

	it("scrolling up and down doesn't page", () => {
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} />);
		for (let i = 0; i < 10; i++) wheel(5, 40);
		act(() => vi.runAllTimers());
		expect(onLeft).not.toHaveBeenCalled();
	});

	it("none of this in the iPhone app", () => {
		document.documentElement.classList.add("ios-app");
		const onLeft = vi.fn();
		render(<PagerWithButton onLeft={onLeft} />);
		mouseDrag(screen.getByTestId("pager"), 80);
		key("ArrowRight");
		for (let i = 0; i < 10; i++) wheel(20);
		act(() => vi.runAllTimers());
		expect(onLeft).not.toHaveBeenCalled();
	});
});
