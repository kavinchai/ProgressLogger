import { describe, expect, it, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OfflineBanner from "../components/OfflineBanner";
import useNetworkStore from "../store/networkStore";
import useAuthStore from "../store/authStore";
import useOutboxStore from "../store/outboxStore";
import { localDateStr, shortDate } from "../utils/date";

const SAVED_AT = "progresslog-cache:alice:savedAt";

beforeEach(() => {
	useAuthStore.setState({ authenticated: true, username: "alice" });
	useOutboxStore.setState({ changes: [], rejected: 0, stalled: false });
});

describe("OfflineBanner", () => {
	it("shows nothing while online", () => {
		render(<OfflineBanner />);
		expect(screen.queryByRole("status")).toBeNull();
	});

	it("appears when the app goes offline, with the time the data is from", () => {
		const at = new Date();
		at.setHours(14, 14, 0, 0);
		localStorage.setItem(SAVED_AT, String(at.getTime()));
		render(<OfflineBanner />);
		act(() => useNetworkStore.setState({ offline: true }));
		expect(screen.getByRole("status")).toHaveTextContent(
			/^Offline · showing data from 2:14\sPM$/,
		);
	});

	it("shows the day for data from an earlier day", () => {
		const at = new Date();
		at.setDate(at.getDate() - 3);
		localStorage.setItem(SAVED_AT, String(at.getTime()));
		useNetworkStore.setState({ offline: true });
		render(<OfflineBanner />);
		expect(screen.getByRole("status")).toHaveTextContent(
			`Offline · showing data from ${shortDate(localDateStr(at))}`,
		);
	});

	it("just says offline when nothing has been saved yet", () => {
		useNetworkStore.setState({ offline: true });
		render(<OfflineBanner />);
		expect(screen.getByRole("status")).toHaveTextContent("You're offline");
	});

	it("says changes will upload later, then that they're uploading", () => {
		useNetworkStore.setState({ offline: true });
		useOutboxStore.setState({ changes: [{ id: "c1" }] });
		render(<OfflineBanner />);
		expect(screen.getByRole("status")).toHaveTextContent(
			"Offline · your changes will upload later",
		);
		act(() => useNetworkStore.setState({ offline: false }));
		expect(screen.getByRole("status")).toHaveTextContent(
			"Uploading your changes…",
		);
		act(() => useOutboxStore.setState({ changes: [] }));
		expect(screen.queryByRole("status")).toBeNull();
	});

	it("doesn't claim to be uploading while the server isn't taking changes", () => {
		useOutboxStore.setState({ changes: [{ id: "c1" }], stalled: true });
		render(<OfflineBanner />);
		expect(screen.getByRole("status")).toHaveTextContent(
			/^Your changes will upload later$/,
		);
	});

	it("keeps saying when a change couldn't be uploaded, until dismissed", async () => {
		useOutboxStore.setState({ rejected: 2 });
		render(<OfflineBanner />);
		expect(screen.getByRole("status")).toHaveTextContent(
			"Couldn't upload 2 changes you made offline.",
		);
		await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(screen.queryByRole("status")).toBeNull();
	});
});
