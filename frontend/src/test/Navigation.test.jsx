import { describe, expect, it, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Sidebar from "../components/layout/Sidebar";
import BottomTabBar from "../components/layout/BottomTabBar";
import useAuthStore from "../store/authStore";
import api from "../api";
import { forgetPush } from "../native/push";

vi.mock("../api", () => ({
	default: { post: vi.fn(() => Promise.resolve({})) },
}));
vi.mock("../native/push", () => ({
	forgetPush: vi.fn(() => Promise.resolve()),
}));

const setDark = vi.fn();
vi.mock("../hooks/useTheme", () => ({
	default: () => [false, setDark],
}));

beforeEach(() => {
	useAuthStore.setState({ authenticated: true, username: "alice" });
	setDark.mockClear();
});

describe("main navigation", () => {
	it("shows the cleaner top-level split in the desktop sidebar", () => {
		render(
			<BrowserRouter>
				<Sidebar />
			</BrowserRouter>,
		);

		const nav = screen.getByRole("navigation");
		expect(within(nav).getByRole("link", { name: "Today" })).toHaveAttribute(
			"href",
			"/today",
		);
		expect(within(nav).getByRole("link", { name: "History" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(within(nav).getByRole("link", { name: "Progress" })).toHaveAttribute(
			"href",
			"/progress",
		);
		expect(
			within(nav).getByRole("link", { name: "Community" }),
		).toHaveAttribute("href", "/community");
		expect(within(nav).getByRole("link", { name: "Settings" })).toHaveAttribute(
			"href",
			"/settings",
		);

		expect(
			within(nav).queryByRole("link", { name: "Weekly Stats" }),
		).not.toBeInTheDocument();
		expect(
			within(nav).queryByRole("link", { name: "Total Stats" }),
		).not.toBeInTheDocument();
		expect(
			within(nav).queryByRole("link", { name: "Strength" }),
		).not.toBeInTheDocument();
		expect(
			within(nav).queryByRole("link", { name: "Cardio" }),
		).not.toBeInTheDocument();
	});

	it("uses the same top-level split in the mobile bottom tab bar", () => {
		render(
			<BrowserRouter>
				<BottomTabBar />
			</BrowserRouter>,
		);

		const nav = screen.getByRole("navigation", { name: "Primary" });
		expect(within(nav).getByRole("link", { name: "Today" })).toHaveAttribute(
			"href",
			"/today",
		);
		expect(within(nav).getByRole("link", { name: "History" })).toHaveAttribute(
			"href",
			"/history",
		);
		expect(within(nav).getByRole("link", { name: "Progress" })).toHaveAttribute(
			"href",
			"/progress",
		);
		expect(
			within(nav).getByRole("link", { name: "Community" }),
		).toHaveAttribute("href", "/community");
		expect(within(nav).getByRole("link", { name: "Settings" })).toHaveAttribute(
			"href",
			"/settings",
		);

		// The bottom tab bar only surfaces the five primary destinations.
		expect(within(nav).getAllByRole("link")).toHaveLength(5);
		expect(
			within(nav).queryByRole("link", { name: "Strength" }),
		).not.toBeInTheDocument();
		expect(
			within(nav).queryByRole("link", { name: "Cardio" }),
		).not.toBeInTheDocument();
	});

	it("shows the anvil logo mark next to the brand in the sidebar", () => {
		const { container } = render(
			<BrowserRouter>
				<Sidebar />
			</BrowserRouter>,
		);

		for (const selector of [".sidebar-logo"]) {
			const mark = container.querySelector(`${selector} img.brand-mark`);
			expect(mark).toHaveAttribute("src", "/favicon.svg");
			// Decorative: the brand name next to it is the accessible label.
			expect(mark).toHaveAttribute("alt", "");
		}
	});
});

describe("sidebar Log Out", () => {
	it("stops this phone's notifications and ends the session", async () => {
		render(
			<BrowserRouter>
				<Sidebar />
			</BrowserRouter>,
		);

		await userEvent.click(screen.getByRole("button", { name: "Log Out" }));

		expect(forgetPush).toHaveBeenCalled();
		expect(api.post).toHaveBeenCalledWith("/auth/logout");
		expect(useAuthStore.getState().authenticated).toBe(false);
	});
});
