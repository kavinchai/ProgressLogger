import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import ErrorBoundary, { PageBoundary } from "../components/ErrorBoundary";
import { reportCrash } from "../utils/crashReport";

vi.mock("../utils/crashReport", () => ({ reportCrash: vi.fn() }));

const error = new TypeError("boom");
function Broken() {
	throw error;
}

beforeEach(() => {
	reportCrash.mockReset();
	vi.spyOn(console, "error").mockImplementation(() => {}); // React logs it too
});
afterEach(() => vi.restoreAllMocks());

describe("a page that crashes", () => {
	it("shows the error screen with its title, reports it, and other pages still work", async () => {
		render(
			<MemoryRouter initialEntries={["/history/weekly"]}>
				<PageBoundary>
					<Routes>
						<Route path="/history/*" element={<Broken />} />
						<Route path="/today" element={<p>Today page</p>} />
					</Routes>
				</PageBoundary>
				<Link to="/today">Today</Link>
			</MemoryRouter>,
		);
		expect(screen.getByRole("heading", { name: "History" })).toBeVisible();
		expect(screen.getByRole("alert")).toHaveTextContent("Something Went Wrong");
		expect(screen.getByRole("button", { name: "Reload" })).toBeVisible();
		expect(reportCrash).toHaveBeenCalledOnce();
		expect(reportCrash).toHaveBeenCalledWith(error, "History");

		await userEvent.click(screen.getByRole("link", { name: "Today" }));
		expect(screen.getByText("Today page")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});

describe("a crash outside a page", () => {
	it("covers the app in the chosen theme, and Reload reloads it", async () => {
		localStorage.setItem("theme", "dark");
		const reload = vi.fn();
		vi.stubGlobal("location", { ...window.location, reload });
		render(
			<ErrorBoundary>
				<Broken />
			</ErrorBoundary>,
		);
		expect(document.documentElement).toHaveClass("dark");
		await userEvent.click(screen.getByRole("button", { name: "Reload" }));
		expect(reload).toHaveBeenCalled();
		expect(reportCrash).toHaveBeenCalledWith(error, "App");
		vi.unstubAllGlobals();
		localStorage.removeItem("theme");
		document.documentElement.classList.remove("dark");
	});
});
