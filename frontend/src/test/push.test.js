import { describe, expect, it, vi, beforeEach } from "vitest";

const plugin = vi.hoisted(() => ({
	register: vi.fn(),
	permission: vi.fn(),
	addListener: vi.fn(),
}));
const platform = vi.hoisted(() => ({ ios: true }));
const api = vi.hoisted(() => ({
	post: vi.fn(() => Promise.resolve({})),
	delete: vi.fn(() => Promise.resolve({})),
}));

vi.mock("@capacitor/core", () => ({ registerPlugin: () => plugin }));
vi.mock("../native/platform", () => ({ isIOSApp: () => platform.ios }));
vi.mock("../api", () => ({ default: api }));

import {
	enablePush,
	forgetPush,
	onPushOpened,
	refreshPush,
} from "../native/push";

beforeEach(() => {
	vi.clearAllMocks();
	platform.ios = true;
	localStorage.clear();
});

describe("Push notifications (native)", () => {
	it("once allowed, registers this phone with the server", async () => {
		plugin.register.mockResolvedValue({ token: "abc123", sandbox: true });

		await expect(enablePush()).resolves.toBe(true);

		expect(api.post).toHaveBeenCalledWith("/notifications/device", {
			token: "abc123",
			sandbox: true,
		});
	});

	it("sends nothing when notifications aren't allowed", async () => {
		plugin.register.mockRejectedValue(new Error("denied"));

		await expect(enablePush()).resolves.toBe(false);

		expect(api.post).not.toHaveBeenCalled();
	});

	it("does nothing on the website", async () => {
		platform.ios = false;
		localStorage.setItem("progresslog-push-token", "abc123");

		await expect(enablePush()).resolves.toBe(false);
		await refreshPush();
		await forgetPush();

		expect(plugin.register).not.toHaveBeenCalled();
		expect(plugin.permission).not.toHaveBeenCalled();
		expect(api.post).not.toHaveBeenCalled();
		expect(api.delete).not.toHaveBeenCalled();
	});

	it("on opening, re-registers only if already allowed, so it never asks", async () => {
		plugin.register.mockResolvedValue({ token: "abc123", sandbox: false });
		plugin.permission.mockResolvedValueOnce({ status: "prompt" });
		await refreshPush();
		expect(plugin.register).not.toHaveBeenCalled();

		plugin.permission.mockResolvedValueOnce({ status: "granted" });
		await refreshPush();
		expect(api.post).toHaveBeenCalledWith("/notifications/device", {
			token: "abc123",
			sandbox: false,
		});
	});

	it("signing out removes this phone from the account", async () => {
		plugin.register.mockResolvedValue({ token: "abc123", sandbox: false });
		await enablePush();

		await forgetPush();
		expect(api.delete).toHaveBeenCalledWith("/notifications/device/abc123");

		api.delete.mockClear();
		await forgetPush();
		expect(api.delete).not.toHaveBeenCalled();
	});

	it("tapping a notification says where to open", () => {
		let fire;
		plugin.addListener.mockImplementation((event, cb) => {
			if (event === "opened") fire = cb;
			return Promise.resolve({ remove: vi.fn() });
		});
		const handler = vi.fn();

		onPushOpened(handler);
		fire({ open: "notifications" });

		expect(handler).toHaveBeenCalledWith("notifications");
	});
});
