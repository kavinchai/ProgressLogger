import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import BottomTabBar from "../components/layout/BottomTabBar";

vi.mock("../components/layout/BottomTabBar.css", () => ({}));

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
