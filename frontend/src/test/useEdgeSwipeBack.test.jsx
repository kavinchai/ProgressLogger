import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import useEdgeSwipeBack from "../hooks/useEdgeSwipeBack";
import { navTransition } from "../utils/navTransition";

vi.mock("../native/platform", () => ({ isIOSApp: vi.fn(() => true) }));
import { isIOSApp } from "../native/platform";

function Screen({ onBack }) {
	useEdgeSwipeBack(onBack);
	return <main className="main-content">detail</main>;
}

let now = 0;
const touch = (type, x, y = 300) =>
	fireEvent[type](document, {
		touches: type === "touchEnd" ? [] : [{ clientX: x, clientY: y }],
		changedTouches: [{ clientX: x, clientY: y }],
	});
const page = () => document.querySelector(".main-content");

beforeEach(() => {
	now = 0;
	vi.spyOn(performance, "now").mockImplementation(() => now);
	Object.defineProperty(window, "innerWidth", {
		value: 375,
		configurable: true,
	});
	isIOSApp.mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

describe("useEdgeSwipeBack", () => {
	it("the screen follows a finger dragged in from the left edge", () => {
		render(<Screen onBack={vi.fn()} />);
		touch("touchStart", 8);
		now = 100;
		touch("touchMove", 108);
		expect(page().style.transform).toBe("translateX(100px)");
	});

	it("dragging past about a third of the screen goes back", () => {
		const onBack = vi.fn();
		render(<Screen onBack={onBack} />);
		touch("touchStart", 8);
		now = 400;
		touch("touchMove", 208);
		now = 600;
		touch("touchEnd", 208);
		expect(onBack).toHaveBeenCalledTimes(1);
	});

	it("a quick flick goes back even if it's short", () => {
		const onBack = vi.fn();
		render(<Screen onBack={onBack} />);
		touch("touchStart", 8);
		now = 50;
		touch("touchMove", 78);
		touch("touchEnd", 78);
		expect(onBack).toHaveBeenCalledTimes(1);
	});

	it("a short slow drag springs back", () => {
		const onBack = vi.fn();
		render(<Screen onBack={onBack} />);
		touch("touchStart", 8);
		now = 400;
		touch("touchMove", 68);
		now = 600;
		touch("touchEnd", 68);
		expect(onBack).not.toHaveBeenCalled();
		expect(page().style.transform).toBe("");
	});

	it("ignores touches away from the edge and vertical scrolls", () => {
		const onBack = vi.fn();
		render(<Screen onBack={onBack} />);
		touch("touchStart", 120);
		touch("touchMove", 300);
		touch("touchEnd", 300);
		touch("touchStart", 8, 300);
		touch("touchMove", 14, 400);
		touch("touchMove", 200, 420);
		touch("touchEnd", 200, 420);
		expect(onBack).not.toHaveBeenCalled();
		expect(page().style.transform).toBe("");
	});

	it("does nothing on the website (Safari has its own swipe back)", () => {
		isIOSApp.mockReturnValue(false);
		render(<Screen onBack={vi.fn()} />);
		touch("touchStart", 8);
		touch("touchMove", 108);
		expect(page().style.transform).toBe("");
	});

	it("the back it triggers doesn't slide the screen a second time", () => {
		document.startViewTransition = vi.fn();
		const update = vi.fn();
		render(<Screen onBack={() => navTransition("pop", update)} />);
		touch("touchStart", 8);
		now = 50;
		touch("touchMove", 200);
		touch("touchEnd", 200);
		expect(update).toHaveBeenCalledTimes(1);
		expect(document.startViewTransition).not.toHaveBeenCalled();
		delete document.startViewTransition;
	});
});
