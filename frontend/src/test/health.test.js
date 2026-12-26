import { describe, expect, it, vi, beforeEach } from "vitest";

const plugin = vi.hoisted(() => ({
	isAvailable: vi.fn(),
	requestAuthorization: vi.fn(),
	dailySteps: vi.fn(),
	dailyWeights: vi.fn(),
}));
const platform = vi.hoisted(() => ({ native: false, name: "web" }));

vi.mock("@capacitor/core", () => ({
	Capacitor: {
		isNativePlatform: () => platform.native,
		getPlatform: () => platform.name,
	},
	registerPlugin: () => plugin,
}));
vi.mock("../api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../hooks/useFetch", () => ({
	refreshEndpoint: vi.fn(),
	clearFetchCache: vi.fn(),
}));

import api from "../api";
import useAuthStore from "../store/authStore";
import useOutboxStore from "../store/outboxStore";
import { refreshEndpoint } from "../hooks/useFetch";
import {
	connectHealth,
	importNewWeights,
	isHealthConnected,
	isAutoStepsOn,
	isAutoWeightOn,
	isHealthSupported,
	lastHealthSync,
	setAutoSteps,
	setAutoWeight,
	syncHealth,
} from "../native/health";

beforeEach(() => {
	vi.clearAllMocks();
	localStorage.clear();
	platform.native = true;
	platform.name = "ios";
	plugin.isAvailable.mockResolvedValue({ available: true });
	plugin.requestAuthorization.mockResolvedValue({});
	plugin.dailySteps.mockResolvedValue({
		days: [{ date: "2026-11-12", steps: 9000 }],
	});
	plugin.dailyWeights.mockResolvedValue({
		days: [{ date: "2026-11-12", pounds: 181.2 }],
	});
	api.get.mockImplementation((url) =>
		Promise.resolve({
			data: url === "/steps" ? [{ logDate: "2026-11-12", steps: 9000 }] : [],
		}),
	);
	api.post.mockResolvedValue({});
});

describe("isHealthSupported", () => {
	it("is false in a browser", () => {
		platform.native = false;
		platform.name = "web";
		expect(isHealthSupported()).toBe(false);
	});

	it("is true in the iOS app", () => {
		expect(isHealthSupported()).toBe(true);
	});
});

describe("syncHealth", () => {
	it("reads Health, writes only what changed and refreshes steps and weight", async () => {
		const result = await syncHealth(7);

		expect(plugin.dailySteps).toHaveBeenCalledWith({ days: 7 });
		expect(plugin.dailyWeights).toHaveBeenCalledWith({ days: 7 });
		expect(api.post).toHaveBeenCalledTimes(1);
		expect(api.post).toHaveBeenCalledWith("/weight", {
			logDate: "2026-11-12",
			weightLbs: 181.2,
		});
		expect(refreshEndpoint).toHaveBeenCalledWith("/steps");
		expect(refreshEndpoint).toHaveBeenCalledWith("/weight");
		expect(result).toEqual({ steps: 0, weights: 1 });
	});
});

describe("connectHealth", () => {
	it("asks for permission, imports 30 days and remembers the connection", async () => {
		expect(isHealthConnected()).toBe(false);

		await connectHealth();

		expect(plugin.requestAuthorization).toHaveBeenCalled();
		expect(plugin.dailySteps).toHaveBeenCalledWith({ days: 30 });
		expect(isHealthConnected()).toBe(true);
	});

	it("does not connect when Health is unavailable", async () => {
		plugin.isAvailable.mockResolvedValue({ available: false });

		await expect(connectHealth()).rejects.toThrow(/not available/i);
		expect(isHealthConnected()).toBe(false);
	});
});

describe("syncHealth — more cases", () => {
	it("writes steps for days whose totals changed", async () => {
		plugin.dailySteps.mockResolvedValue({
			days: [{ date: "2026-11-12", steps: 12000 }],
		});
		await syncHealth(7);
		expect(api.post).toHaveBeenCalledWith("/steps", {
			logDate: "2026-11-12",
			steps: 12000,
		});
	});

	it("records when it last synced", async () => {
		expect(lastHealthSync()).toBeNull();
		await syncHealth(7);
		expect(lastHealthSync()).not.toBeNull();
	});

	it("stops and does not record a sync when saving fails", async () => {
		api.post.mockRejectedValue(new Error("Network Error"));
		await expect(syncHealth(7)).rejects.toThrow("Network Error");
		expect(lastHealthSync()).toBeNull();
		expect(refreshEndpoint).not.toHaveBeenCalled();
	});
});

describe("connectHealth — failures", () => {
	it("stays disconnected when permission is refused", async () => {
		plugin.requestAuthorization.mockRejectedValue(new Error("Denied"));
		await expect(connectHealth()).rejects.toThrow("Denied");
		expect(isHealthConnected()).toBe(false);
	});
});

describe("logging out", () => {
	it("forgets the Apple Health connection so the next account doesn't import it", async () => {
		useAuthStore.setState({ authenticated: true, username: "alice" });
		await connectHealth();
		expect(isHealthConnected()).toBe(true);

		useAuthStore.setState({ authenticated: false, username: null });

		expect(isHealthConnected()).toBe(false);
		expect(lastHealthSync()).toBeNull();
	});
});

describe("automatic step updates", () => {
	it("are off until the user turns them on", () => {
		expect(isAutoStepsOn()).toBe(false);
		setAutoSteps(true);
		expect(isAutoStepsOn()).toBe(true);
		setAutoSteps(false);
		expect(isAutoStepsOn()).toBe(false);
	});

	it("a steps-only sync never reads or writes weight", async () => {
		plugin.dailySteps.mockResolvedValue({
			days: [{ date: "2026-11-12", steps: 12000 }],
		});
		const result = await syncHealth(7, { weights: false });

		expect(plugin.dailyWeights).not.toHaveBeenCalled();
		expect(api.get).not.toHaveBeenCalledWith("/weight");
		expect(api.post).toHaveBeenCalledTimes(1);
		expect(api.post).toHaveBeenCalledWith("/steps", {
			logDate: "2026-11-12",
			steps: 12000,
		});
		expect(refreshEndpoint).toHaveBeenCalledWith("/steps");
		expect(refreshEndpoint).not.toHaveBeenCalledWith("/weight");
		expect(result).toEqual({ steps: 1, weights: 0 });
	});

	it("are switched off on logout", () => {
		useAuthStore.setState({ authenticated: true, username: "alice" });
		setAutoSteps(true);
		useAuthStore.setState({ authenticated: false, username: null });
		expect(isAutoStepsOn()).toBe(false);
	});
});

describe("automatic weight updates", () => {
	const day = "2026-11-12";
	const health = (pounds) =>
		plugin.dailyWeights.mockResolvedValue({ days: [{ date: day, pounds }] });
	const logged = (weightLbs) =>
		api.get.mockResolvedValue({
			data: weightLbs ? [{ id: 1, logDate: day, weightLbs }] : [],
		});

	beforeEach(() => {
		useOutboxStore.setState({ changes: [], uploading: null });
		logged(null);
	});

	it("are off until turned on, and off again after logging out", () => {
		expect(isAutoWeightOn()).toBe(false);
		useAuthStore.setState({ authenticated: true, username: "alice" });
		setAutoWeight(true);
		expect(isAutoWeightOn()).toBe(true);
		useAuthStore.setState({ authenticated: false, username: null });
		expect(isAutoWeightOn()).toBe(false);
	});

	it("start fresh for the next account on the phone", async () => {
		useAuthStore.setState({ authenticated: true, username: "alice" });
		await importNewWeights(7);
		useAuthStore.setState({ authenticated: true, username: "bob" });
		api.post.mockClear();

		await importNewWeights(7);

		expect(api.post).toHaveBeenCalledTimes(1);
	});

	it("saves a new weigh-in and leaves steps alone", async () => {
		await importNewWeights(7);

		expect(plugin.dailyWeights).toHaveBeenCalledWith({ days: 7 });
		expect(plugin.dailySteps).not.toHaveBeenCalled();
		expect(api.post).toHaveBeenCalledTimes(1);
		expect(api.post).toHaveBeenCalledWith("/weight", {
			logDate: day,
			weightLbs: 181.2,
		});
		expect(refreshEndpoint).toHaveBeenCalledWith("/weight");
	});

	it("never replaces a weight typed by hand", async () => {
		logged(180);
		await importNewWeights(7);
		expect(api.post).not.toHaveBeenCalled();
	});

	it("never replaces a typed weight that matched the scale", async () => {
		logged(181.2);
		await importNewWeights(7);
		health(183);

		await importNewWeights(7);

		expect(api.post).not.toHaveBeenCalled();
	});

	it("still remembers a deleted weigh-in after Health gives nothing back", async () => {
		await importNewWeights(7);
		api.post.mockClear();
		plugin.dailyWeights.mockResolvedValueOnce({ days: [] });
		await importNewWeights(7);

		await importNewWeights(7);

		expect(api.post).not.toHaveBeenCalled();
	});

	it("doesn't bring back a weigh-in that was deleted", async () => {
		await importNewWeights(7);
		api.post.mockClear();

		await importNewWeights(7);

		expect(api.post).not.toHaveBeenCalled();
	});

	it("doesn't bring back a deleted weigh-in that came from Sync Now", async () => {
		await syncHealth(7);
		api.post.mockClear();

		await importNewWeights(7);

		expect(api.post).not.toHaveBeenCalled();
	});

	it("updates an imported day after weighing in again", async () => {
		await importNewWeights(7);
		logged(181.2);
		health(180.4);

		await importNewWeights(7);

		expect(api.post).toHaveBeenLastCalledWith("/weight", {
			logDate: day,
			weightLbs: 180.4,
		});
	});

	it("tries again next time when saving fails", async () => {
		api.post.mockRejectedValueOnce(new Error("Network Error"));
		await expect(importNewWeights(7)).rejects.toThrow("Network Error");

		await importNewWeights(7);

		expect(api.post).toHaveBeenCalledTimes(2);
	});

	it("waits while a weight logged offline hasn't uploaded", async () => {
		useOutboxStore.setState({
			changes: [
				{
					id: "a",
					method: "post",
					url: "/weight",
					body: { logDate: day, weightLbs: 180 },
				},
			],
		});
		await importNewWeights(7);
		expect(api.post).not.toHaveBeenCalled();
	});

	it("waits for an upload in progress before looking at what's logged", async () => {
		let finish;
		useOutboxStore.setState({
			uploading: new Promise((resolve) => (finish = resolve)),
		});
		const update = importNewWeights(7);
		await Promise.resolve();
		expect(api.get).not.toHaveBeenCalled();

		logged(180);
		finish();
		await update;
		expect(api.post).not.toHaveBeenCalled();
	});
});
