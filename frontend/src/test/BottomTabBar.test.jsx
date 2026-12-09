import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import BottomTabBar from "../components/layout/BottomTabBar";

vi.mock("../components/layout/BottomTabBar.css", () => ({}));
vi.mock("../native/haptics", () => ({ tapSelection: vi.fn() }));
vi.mock("../utils/navTransition", () => ({
	navTransition: vi.fn((direction, update) => update()),
}));

import { tapSelection } from "../native/haptics";
import { navTransition } from "../utils/navTransition";

function renderAt(path) {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<BottomTabBar />
		</MemoryRouter>,
	);
}

describe("BottomTabBar", () => {
	const heard = vi.fn();
	const listen = (e) => heard(e.detail);
	afterEach(() => {
		window.removeEventListener("tab-reselect", listen);
		heard.mockReset();
	});

	it("tapping the tab you're already on announces it, so the page can reset", async () => {
		window.addEventListener("tab-reselect", listen);
		renderAt("/today");
		await userEvent.click(screen.getByRole("link", { name: "Today" }));
		expect(heard).toHaveBeenCalledWith("/today");
	});

	it("tapping another tab just goes there", async () => {
		window.addEventListener("tab-reselect", listen);
		renderAt("/today");
		await userEvent.click(screen.getByRole("link", { name: "History" }));
		expect(heard).not.toHaveBeenCalled();
	});
});

function Where() {
	return <p data-testid="where">{useLocation().pathname}</p>;
}

describe("BottomTabBar — switching tabs", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		window.scrollTo = vi.fn();
	});

	it("another tab fades in, with a tick", async () => {
		render(
			<MemoryRouter initialEntries={["/today"]}>
				<BottomTabBar />
				<Where />
			</MemoryRouter>,
		);
		await userEvent.click(screen.getByRole("link", { name: "History" }));
		expect(navTransition).toHaveBeenCalledWith("tab", expect.any(Function));
		expect(screen.getByTestId("where")).toHaveTextContent("/history");
		expect(tapSelection).toHaveBeenCalledTimes(1);
	});

	it("tapping the tab you're on scrolls to the top, with a tick", async () => {
		renderAt("/today");
		await userEvent.click(screen.getByRole("link", { name: "Today" }));
		expect(window.scrollTo).toHaveBeenCalledWith({
			top: 0,
			behavior: "smooth",
		});
		expect(tapSelection).toHaveBeenCalledTimes(1);
		expect(navTransition).not.toHaveBeenCalled();
	});
});

describe("BottomTabBar — tucks away while scrolling", () => {
	const scrollTo = (y) => {
		window.scrollY = y;
		fireEvent.scroll(window);
	};
	const bar = () => screen.getByRole("navigation", { name: "Primary" });
	afterEach(() => {
		fireEvent.touchEnd(document);
		window.scrollY = 0;
	});

	it("hides when you scroll down with a finger and comes back on the way up", () => {
		renderAt("/today");
		fireEvent.touchStart(document);
		scrollTo(40);
		scrollTo(200);
		expect(bar()).toHaveClass("is-tucked");
		scrollTo(180);
		expect(bar()).not.toHaveClass("is-tucked");
	});

	it("stays near the top of the page", () => {
		renderAt("/today");
		fireEvent.touchStart(document);
		scrollTo(30);
		expect(bar()).not.toHaveClass("is-tucked");
	});

	it("stays put when the page scrolls without a finger (mouse, keyboard)", () => {
		renderAt("/today");
		scrollTo(40);
		scrollTo(400);
		expect(bar()).not.toHaveClass("is-tucked");
	});

	it("stays put when a closed sheet puts the page back where it was", () => {
		renderAt("/today");
		fireEvent.touchStart(document);
		fireEvent.touchEnd(document);
		document.documentElement.dataset.restoringScroll = "1";
		scrollTo(400);
		delete document.documentElement.dataset.restoringScroll;
		expect(bar()).not.toHaveClass("is-tucked");
	});
});
