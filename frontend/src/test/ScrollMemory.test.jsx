import { describe, expect, it, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import ScrollMemory from "../components/ScrollMemory";

// jsdom has no layout, so scrolling is just the page's scrollTop.
const page = document.documentElement;
function scrollPage(y) {
	page.scrollTop = y;
	Object.defineProperty(window, "scrollY", { value: y, configurable: true });
	fireEvent.scroll(window);
}

function Go({ to }) {
	const navigate = useNavigate();
	return <button onClick={() => navigate(to)}>{to}</button>;
}

function renderApp() {
	return render(
		<MemoryRouter initialEntries={["/today"]}>
			<ScrollMemory />
			<Go to="/today" />
			<Go to="/history" />
			<Go to="/settings" />
			<Routes>
				<Route path="*" element={<p>page</p>} />
			</Routes>
		</MemoryRouter>,
	);
}

const go = (to) =>
	act(() => fireEvent.click(screen.getByRole("button", { name: to })));

beforeEach(() => scrollPage(0));

describe("ScrollMemory", () => {
	it("a page you haven't visited opens at the top", () => {
		renderApp();
		scrollPage(300);
		go("/history");
		expect(page.scrollTop).toBe(0);
	});

	it("going back to a tab puts you where you left it", () => {
		renderApp();
		scrollPage(420);
		go("/history");
		scrollPage(150);
		go("/today");
		expect(page.scrollTop).toBe(420);
		go("/history");
		expect(page.scrollTop).toBe(150);
	});
});
