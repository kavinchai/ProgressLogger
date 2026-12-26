import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
	act,
	render,
	screen,
	waitFor,
	within,
	fireEvent,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import Settings from "../pages/Settings";
import useAuthStore from "../store/authStore";
import useUnitStore from "../store/unitStore";
import useOutboxStore, { addChange } from "../store/outboxStore";

function renderSettings() {
	return render(
		<MemoryRouter>
			<Settings />
		</MemoryRouter>,
	);
}

// Mock the CSS
vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapDelete: vi.fn(),
	tapLight: vi.fn(),
	tapSelection: vi.fn(),
}));
vi.mock("../pages/Settings.css", () => ({}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
	...(await importOriginal()),
	useNavigate: () => mockNavigate,
}));

// Personal records feed the privacy preview
vi.mock("../hooks/usePRs", () => ({ default: vi.fn() }));

// Mock the api module directly (Settings.jsx calls api.get/post/put directly)
vi.mock("../api", () => ({
	default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

// Push notifications (iPhone app only) — off unless a test turns them on.
const push = vi.hoisted(() => ({ supported: false }));
vi.mock("../native/push", () => ({
	isPushSupported: () => push.supported,
	forgetPush: vi.fn(() => Promise.resolve()),
}));

// Mock useUserProfile to control goals state
vi.mock("../hooks/useUserProfile", () => ({
	default: vi.fn(),
}));

// Mock data hooks used by export/import section
vi.mock("../hooks/useWeightLog", () => ({ default: vi.fn() }));
vi.mock("../hooks/useNutrition", () => ({ default: vi.fn() }));
vi.mock("../hooks/useWorkouts", () => ({ default: vi.fn() }));
vi.mock("../hooks/useSteps", () => ({ default: vi.fn() }));

// Mock xlsx library
vi.mock("xlsx", () => ({
	utils: {
		json_to_sheet: vi.fn(() => ({})),
		book_new: vi.fn(() => ({})),
		book_append_sheet: vi.fn(),
	},
	writeFile: vi.fn(),
	write: vi.fn(() => new ArrayBuffer(8)),
}));

// The iPhone app shares exports instead of downloading them.
const platform = vi.hoisted(() => ({ ios: false }));
vi.mock("../native/platform", () => ({ isIOSApp: () => platform.ios }));

// Apple Health import (iOS app only) — off unless a test turns it on
vi.mock("../native/health", () => ({
	isHealthSupported: vi.fn(() => false),
	isHealthConnected: vi.fn(() => false),
	lastHealthSync: vi.fn(() => null),
	isAutoStepsOn: vi.fn(() => false),
	setAutoSteps: vi.fn(),
	isAutoWeightOn: vi.fn(() => false),
	setAutoWeight: vi.fn(),
	connectHealth: vi.fn(),
	syncHealth: vi.fn(),
}));

// Sign in with Apple and the Face ID lock (iPhone app only) — off unless a
// test turns them on.
const ios = vi.hoisted(() => ({ apple: false, biometry: "none", lock: false }));
vi.mock("../native/appleSignIn", () => ({
	isAppleSignInAvailable: () => ios.apple,
	signInWithApple: vi.fn(),
}));
vi.mock("../native/biometricLock", () => ({
	biometryType: vi.fn(() => Promise.resolve(ios.biometry)),
	isLockOn: () => ios.lock,
	setLockOn: vi.fn((on) => (ios.lock = on)),
	unlockWithBiometrics: vi.fn(),
}));

import api from "../api";
import * as health from "../native/health";
import { signInWithApple } from "../native/appleSignIn";
import { setLockOn, unlockWithBiometrics } from "../native/biometricLock";
import { forgetPush } from "../native/push";
import useUserProfile from "../hooks/useUserProfile";
import useWeightLog from "../hooks/useWeightLog";
import useNutrition from "../hooks/useNutrition";
import useWorkouts from "../hooks/useWorkouts";
import useSteps from "../hooks/useSteps";
import usePRs from "../hooks/usePRs";
import * as XLSX from "xlsx";

const DEFAULT_GOALS = {
	calorieTargetTraining: 2600,
	calorieTargetRest: 2000,
	proteinTarget: 180,
};

function setupProfile(overrides = {}) {
	useUserProfile.mockReturnValue({
		goals: DEFAULT_GOALS,
		loading: false,
		saving: false,
		error: null,
		saveGoals: vi.fn(),
		...overrides,
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	useAuthStore.setState({ authenticated: true, username: "alice" });
	// Route-specific API GET mocks: email + privacy endpoints
	api.get.mockImplementation((url) => {
		if (url === "/profile/privacy")
			return Promise.resolve({
				data: { shareData: false, shareCalendar: false },
			});
		return Promise.resolve({ data: { email: "alice@example.com" } });
	});
	// Default empty data sets for export/import section
	useWeightLog.mockReturnValue({ data: [], refetch: vi.fn() });
	useNutrition.mockReturnValue({ data: [], refetch: vi.fn() });
	useWorkouts.mockReturnValue({ data: [], refetch: vi.fn() });
	useSteps.mockReturnValue({ data: [], refetch: vi.fn() });
	usePRs.mockReturnValue({ data: [] });
});

// Goals row: shows the current targets; opening it shows the edit form.
async function openGoals() {
	await userEvent.click(
		screen.getByRole("button", { name: /calorie & protein goals/i }),
	);
}

describe("Settings — goals row", () => {
	it("shows loading in the goals row while goals are loading", () => {
		setupProfile({ loading: true });
		renderSettings();
		const row = screen.getByRole("button", {
			name: /calorie & protein goals/i,
		});
		expect(row).toHaveTextContent("Loading…");
		expect(row).toBeDisabled();
	});

	it("summarizes the current goals in the row", () => {
		setupProfile();
		renderSettings();
		expect(
			screen.getByRole("button", { name: /calorie & protein goals/i }),
		).toHaveTextContent("2,600 / 2,000 kcal · 180 g");
		expect(screen.queryByLabelText(/training day/i)).not.toBeInTheDocument();
	});

	it("opens the form under the row, populated with the goals", async () => {
		setupProfile();
		renderSettings();
		await openGoals();
		expect(
			screen.getByRole("button", { name: /calorie & protein goals/i }),
		).toHaveAttribute("aria-expanded", "true");
		expect(screen.getByLabelText(/training day/i)).toHaveValue(2600);
		expect(screen.getByLabelText(/rest day/i)).toHaveValue(2000);
		expect(screen.getByLabelText(/daily protein/i)).toHaveValue(180);
	});

	it("tapping out of a changed field saves the goals as parsed integers, and the form stays open", async () => {
		const saveGoals = vi.fn().mockResolvedValue({});
		setupProfile({ saveGoals });
		renderSettings();
		await openGoals();

		await userEvent.clear(screen.getByLabelText(/training day/i));
		await userEvent.type(screen.getByLabelText(/training day/i), "2800");
		await userEvent.click(screen.getByLabelText(/rest day/i));

		await waitFor(() =>
			expect(saveGoals).toHaveBeenCalledWith({
				calorieTargetTraining: 2800,
				calorieTargetRest: 2000,
				proteinTarget: 180,
			}),
		);
		expect(screen.getByLabelText(/training day/i)).toBeInTheDocument();
	});

	it("Done saves the goals, closes the form and shows Saved!", async () => {
		const saveGoals = vi.fn().mockResolvedValue({});
		setupProfile({ saveGoals });
		renderSettings();
		await openGoals();

		await userEvent.clear(screen.getByLabelText(/training day/i));
		await userEvent.type(screen.getByLabelText(/training day/i), "2800");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(saveGoals).toHaveBeenCalledWith({
				calorieTargetTraining: 2800,
				calorieTargetRest: 2000,
				proteinTarget: 180,
			}),
		);
		expect(await screen.findByText(/saved!/i)).toBeInTheDocument();
		expect(screen.queryByLabelText(/training day/i)).not.toBeInTheDocument();
	});

	it("Done with nothing changed closes the form without saving", async () => {
		const saveGoals = vi.fn();
		setupProfile({ saveGoals });
		renderSettings();
		await openGoals();
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() =>
			expect(screen.queryByLabelText(/training day/i)).not.toBeInTheDocument(),
		);
		expect(saveGoals).not.toHaveBeenCalled();
		expect(screen.queryByText(/saved!/i)).not.toBeInTheDocument();
	});

	it("shows the hook error inside the open form", async () => {
		setupProfile({ error: "Failed to save goals" });
		renderSettings();
		await openGoals();
		expect(screen.getByText(/failed to save goals/i)).toBeInTheDocument();
	});
});

describe("Settings — preferences", () => {
	beforeEach(() => {
		useUnitStore.setState({ unit: "lbs" });
		localStorage.removeItem("theme");
	});

	it("weight unit is a lbs | kg choice that switches the unit", async () => {
		setupProfile();
		renderSettings();
		const group = screen.getByRole("group", { name: /weight unit/i });
		const lbs = within(group).getByRole("button", { name: "lbs" });
		const kg = within(group).getByRole("button", { name: "kg" });
		expect(lbs).toHaveAttribute("aria-pressed", "true");

		await userEvent.click(kg);

		expect(useUnitStore.getState().unit).toBe("kg");
		expect(kg).toHaveAttribute("aria-pressed", "true");
		expect(lbs).toHaveAttribute("aria-pressed", "false");
	});

	it("clicking the unit that is already selected keeps it", async () => {
		setupProfile();
		renderSettings();
		const group = screen.getByRole("group", { name: /weight unit/i });
		await userEvent.click(within(group).getByRole("button", { name: "lbs" }));
		expect(useUnitStore.getState().unit).toBe("lbs");
	});

	it("theme offers Light, Dark and System and saves the choice", async () => {
		setupProfile();
		renderSettings();
		const group = screen.getByRole("group", { name: /theme/i });
		expect(
			within(group).getByRole("button", { name: "Light" }),
		).toHaveAttribute("aria-pressed", "true");

		await userEvent.click(within(group).getByRole("button", { name: "Dark" }));
		expect(localStorage.getItem("theme")).toBe("dark");
		expect(document.documentElement.classList.contains("dark")).toBe(true);

		await userEvent.click(
			within(group).getByRole("button", { name: "System" }),
		);
		expect(localStorage.getItem("theme")).toBe("system");
		expect(
			within(group).getByRole("button", { name: "System" }),
		).toHaveAttribute("aria-pressed", "true");
	});
});

describe("Settings — crash reports", () => {
	afterEach(() => localStorage.removeItem("crash-reports"));

	it("are on until turned off, and stay off", async () => {
		const { unmount } = renderSettings();
		const toggle = screen.getByRole("switch", { name: "Send Crash Reports" });
		expect(toggle).toHaveAttribute("aria-checked", "true");
		await userEvent.click(toggle);
		expect(toggle).toHaveAttribute("aria-checked", "false");
		unmount();
		renderSettings();
		expect(
			screen.getByRole("switch", { name: "Send Crash Reports" }),
		).toHaveAttribute("aria-checked", "false");
	});
});

describe("Settings — integrations", () => {
	it("the Claude row opens the setup page", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /claude integration/i }),
		);
		expect(mockNavigate).toHaveBeenCalledWith("/claude-setup");
	});
});

describe("Settings — Apple Health", () => {
	afterEach(() => {
		health.isHealthSupported.mockReturnValue(false);
		health.isHealthConnected.mockReturnValue(false);
		health.lastHealthSync.mockReturnValue(null);
		health.isAutoStepsOn.mockReturnValue(false);
	});

	it("is hidden outside the iOS app", () => {
		setupProfile();
		renderSettings();
		expect(screen.queryByText("Apple Health")).not.toBeInTheDocument();
	});

	it("connects and imports from Apple Health", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.connectHealth.mockImplementation(async () => {
			health.isHealthConnected.mockReturnValue(true);
			health.lastHealthSync.mockReturnValue(new Date().toISOString());
			return { steps: 12, weights: 5 };
		});
		setupProfile();
		renderSettings();

		await userEvent.click(screen.getByRole("button", { name: "Connect" }));

		expect(health.connectHealth).toHaveBeenCalled();
		expect(
			await screen.findByText(/imported 12 days of steps and 5 weigh-ins/i),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Sync Now" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("switch", { name: "Update Steps Automatically" }),
		).toHaveAttribute("aria-checked", "false");
	});

	it("shows why connecting failed", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(false);
		health.connectHealth.mockRejectedValue(
			new Error("Apple Health is not available on this device."),
		);
		setupProfile();
		renderSettings();

		await userEvent.click(screen.getByRole("button", { name: "Connect" }));

		expect(
			await screen.findByText(/not available on this device/i),
		).toBeInTheDocument();
	});

	it("shows when Apple Health last synced", () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(true);
		health.lastHealthSync.mockReturnValue(
			new Date(2026, 10, 12, 15, 0).toISOString(),
		);
		setupProfile();
		renderSettings();
		expect(screen.getByText("Last synced 11/12/26")).toBeInTheDocument();
	});

	it("offers automatic step updates only after connecting", () => {
		health.isHealthSupported.mockReturnValue(true);
		setupProfile();
		renderSettings();
		expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
		expect(
			screen.queryByRole("switch", { name: "Update Steps Automatically" }),
		).not.toBeInTheDocument();
	});

	it("shows a switch that was left on, and turns it off", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(true);
		health.isAutoStepsOn.mockReturnValue(true);
		setupProfile();
		renderSettings();

		const toggle = screen.getByRole("switch", {
			name: "Update Steps Automatically",
		});
		expect(toggle).toHaveAttribute("aria-checked", "true");

		await userEvent.click(toggle);

		expect(health.setAutoSteps).toHaveBeenCalledWith(false);
		expect(toggle).toHaveAttribute("aria-checked", "false");
	});

	it("automatic step updates start off and turn on from the switch", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(true);
		setupProfile();
		renderSettings();

		const toggle = screen.getByRole("switch", {
			name: "Update Steps Automatically",
		});
		expect(toggle).toHaveAttribute("aria-checked", "false");

		await userEvent.click(toggle);

		expect(health.setAutoSteps).toHaveBeenCalledWith(true);
		expect(toggle).toHaveAttribute("aria-checked", "true");
	});

	it("turns automatic weight updates on without touching steps", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(true);
		setupProfile();
		renderSettings();

		const toggle = screen.getByRole("switch", {
			name: "Update Weight Automatically",
		});
		expect(toggle).toHaveAttribute("aria-checked", "false");

		await userEvent.click(toggle);

		expect(health.setAutoWeight).toHaveBeenCalledWith(true);
		expect(toggle).toHaveAttribute("aria-checked", "true");
		expect(health.setAutoSteps).not.toHaveBeenCalled();
	});

	it("syncs on demand once connected", async () => {
		health.isHealthSupported.mockReturnValue(true);
		health.isHealthConnected.mockReturnValue(true);
		health.syncHealth.mockResolvedValue({ steps: 1, weights: 0 });
		setupProfile();
		renderSettings();

		await userEvent.click(screen.getByRole("button", { name: "Sync Now" }));

		expect(health.syncHealth).toHaveBeenCalledWith(30);
		expect(
			await screen.findByText(/imported 1 day of steps and 0 weigh-ins/i),
		).toBeInTheDocument();
	});
});

describe("Settings — privacy preview", () => {
	it("previews what others see using the top two lifts", async () => {
		usePRs.mockReturnValue({
			data: [
				{ exerciseName: "Curl", maxWeightLbs: 40 },
				{ exerciseName: "Squats", maxWeightLbs: 275 },
				{ exerciseName: "Bench Press", maxWeightLbs: 225 },
			],
		});
		setupProfile();
		renderSettings();
		expect(
			await screen.findByText(
				"Friends see: alice · Squats 275 lbs · Bench Press 225 lbs",
			),
		).toBeInTheDocument();
	});
});

describe("Settings — account rows", () => {
	async function waitForEmail() {
		await waitFor(() =>
			expect(screen.getByRole("button", { name: /^email/i })).toHaveTextContent(
				"alice@example.com",
			),
		);
	}

	it("shows username and email as rows, with no form open", async () => {
		setupProfile();
		renderSettings();
		expect(
			screen.getByRole("button", { name: /^username/i }),
		).toHaveTextContent("alice");
		await waitForEmail();
		expect(
			screen.queryByLabelText(/current password/i),
		).not.toBeInTheDocument();
	});

	it("stops phones from capitalizing or autocorrecting the new username", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^username/i }));
		const input = screen.getByLabelText(/new username/i);
		expect(input).toHaveAttribute("autocapitalize", "none");
		expect(input).toHaveAttribute("autocorrect", "off");
		expect(input).toHaveAttribute("spellcheck", "false");
	});

	it("changes the username with the current password", async () => {
		api.put.mockResolvedValue({ data: { username: "bob" } });
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^username/i }));
		await userEvent.type(screen.getByLabelText(/new username/i), "bob");
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"pw123456",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /save username/i }),
		);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/credentials", {
				currentPassword: "pw123456",
				newUsername: "bob",
			}),
		);
		await waitFor(() => expect(useAuthStore.getState().username).toBe("bob"));
		expect(screen.queryByLabelText(/new username/i)).not.toBeInTheDocument();
	});

	it("shows the server error when the username change fails", async () => {
		api.put.mockRejectedValue({
			response: { data: { message: "Username already exists" } },
		});
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^username/i }));
		await userEvent.type(screen.getByLabelText(/new username/i), "taken");
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"pw123456",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /save username/i }),
		);

		expect(
			await screen.findByText(/username already exists/i),
		).toBeInTheDocument();
	});

	it("changes the email after verifying the current password", async () => {
		api.post.mockResolvedValue({});
		api.put.mockResolvedValue({});
		setupProfile();
		renderSettings();
		await waitForEmail();
		await userEvent.click(screen.getByRole("button", { name: /^email/i }));
		await userEvent.type(
			screen.getByLabelText(/new email/i),
			"new@example.com",
		);
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"pw123456",
		);
		await userEvent.click(screen.getByRole("button", { name: /save email/i }));

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/email", {
				email: "new@example.com",
			}),
		);
		expect(api.post).toHaveBeenCalledWith("/profile/verify-password", {
			password: "pw123456",
		});
		await waitFor(() =>
			expect(screen.getByRole("button", { name: /^email/i })).toHaveTextContent(
				"new@example.com",
			),
		);
	});

	it("does not save the email when the password is wrong", async () => {
		api.post.mockRejectedValue({
			response: { status: 400, data: { message: "Incorrect password." } },
		});
		setupProfile();
		renderSettings();
		await waitForEmail();
		await userEvent.click(screen.getByRole("button", { name: /^email/i }));
		await userEvent.type(
			screen.getByLabelText(/new email/i),
			"new@example.com",
		);
		await userEvent.type(screen.getByLabelText(/current password/i), "wrong");
		await userEvent.click(screen.getByRole("button", { name: /save email/i }));

		expect(await screen.findByText(/incorrect password/i)).toBeInTheDocument();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("rejects an unchanged email without calling the API", async () => {
		setupProfile();
		renderSettings();
		await waitForEmail();
		await userEvent.click(screen.getByRole("button", { name: /^email/i }));
		await userEvent.type(
			screen.getByLabelText(/new email/i),
			"alice@example.com",
		);
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"pw123456",
		);
		await userEvent.click(screen.getByRole("button", { name: /save email/i }));

		expect(await screen.findByText(/already your email/i)).toBeInTheDocument();
		expect(api.post).not.toHaveBeenCalled();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("changes the password when the confirmation matches", async () => {
		api.put.mockResolvedValue({ data: { username: "alice" } });
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"oldpass1",
		);
		await userEvent.type(screen.getByLabelText(/^new password/i), "newpass1");
		await userEvent.type(
			screen.getByLabelText(/confirm new password/i),
			"newpass1",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /update password/i }),
		);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/credentials", {
				currentPassword: "oldpass1",
				newPassword: "newpass1",
			}),
		);
	});

	it("blocks a password change when the confirmation does not match", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"oldpass1",
		);
		await userEvent.type(screen.getByLabelText(/^new password/i), "newpass1");
		await userEvent.type(
			screen.getByLabelText(/confirm new password/i),
			"newpass2",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /update password/i }),
		);

		expect(
			await screen.findByText(/passwords don.t match/i),
		).toBeInTheDocument();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("blocks a new password shorter than 6 characters", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"oldpass1",
		);
		await userEvent.type(screen.getByLabelText(/^new password/i), "abc");
		await userEvent.type(screen.getByLabelText(/confirm new password/i), "abc");
		await userEvent.click(
			screen.getByRole("button", { name: /update password/i }),
		);

		expect(
			await screen.findByText(/must be at least 6 characters/i),
		).toBeInTheDocument();
		expect(api.put).not.toHaveBeenCalled();
	});

	it("Show passwords reveals the password fields", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		expect(screen.getByLabelText(/^new password/i)).toHaveAttribute(
			"type",
			"password",
		);
		await userEvent.click(screen.getByLabelText(/show passwords/i));
		expect(screen.getByLabelText(/^new password/i)).toHaveAttribute(
			"type",
			"text",
		);
	});

	it("opening one row closes the other", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^username/i }));
		expect(screen.getByLabelText(/new username/i)).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		expect(screen.queryByLabelText(/new username/i)).not.toBeInTheDocument();
		expect(screen.getByLabelText(/confirm new password/i)).toBeInTheDocument();
	});

	it("Log out ends the session", async () => {
		api.post.mockResolvedValue({});
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^log out$/i }));
		expect(forgetPush).toHaveBeenCalled();
		expect(api.post).toHaveBeenCalledWith("/auth/logout");
		expect(useAuthStore.getState().authenticated).toBe(false);
	});

	it("deletes the account with the current password and ends the session", async () => {
		api.post.mockResolvedValue({});
		setupProfile();
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /^delete account/i }),
		);
		expect(screen.getByText(/can't be undone/i)).toBeInTheDocument();
		await userEvent.type(
			screen.getByLabelText(/current password/i),
			"pw123456",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /^permanently delete$/i }),
		);

		await waitFor(() =>
			expect(useAuthStore.getState().authenticated).toBe(false),
		);
		expect(api.post).toHaveBeenCalledWith("/profile/delete-account", {
			password: "pw123456",
		});
	});

	it("keeps the account and shows the error when the password is wrong", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Incorrect password." } },
		});
		setupProfile();
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /^delete account/i }),
		);
		await userEvent.type(screen.getByLabelText(/current password/i), "wrong");
		await userEvent.click(
			screen.getByRole("button", { name: /^permanently delete$/i }),
		);

		expect(await screen.findByText(/incorrect password/i)).toBeInTheDocument();
		expect(useAuthStore.getState().authenticated).toBe(true);
	});

	it("Delete account opens a sheet that asks for the password", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /^delete account/i }),
		);

		const sheet = screen.getByRole("dialog", { name: "Delete Account" });
		expect(within(sheet).getByText(/can't be undone/i)).toBeInTheDocument();
		expect(
			within(sheet).getByLabelText(/current password/i),
		).toBeInTheDocument();
		expect(
			within(sheet).getByRole("button", { name: /^permanently delete$/i }),
		).toBeInTheDocument();
	});

	it("closing the delete sheet keeps the account", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /^delete account/i }),
		);
		const sheet = screen.getByRole("dialog", { name: "Delete Account" });
		await userEvent.click(within(sheet).getByRole("button", { name: "Close" }));

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(api.post).not.toHaveBeenCalledWith(
			"/profile/delete-account",
			expect.anything(),
		);
		expect(useAuthStore.getState().authenticated).toBe(true);
	});
});

describe("Settings — phone layout", () => {
	beforeEach(() => {
		window.matchMedia = vi.fn().mockImplementation((query) => ({
			matches: query === "(max-width: 640px)",
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		}));
	});

	afterEach(() => {
		delete window.matchMedia;
	});

	it("opens a typed edit in a bottom sheet dialog instead of under the row", async () => {
		setupProfile();
		renderSettings();
		await userEvent.click(screen.getByRole("button", { name: /^username/i }));
		const dialog = screen.getByRole("dialog");
		await userEvent.click(
			within(dialog).getByRole("button", { name: /^close$/i }),
		);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("goals open in a Done sheet like the other edit sheets; closing it any way saves and shows Saved!", async () => {
		const saveGoals = vi.fn().mockResolvedValue({});
		setupProfile({ saveGoals });
		renderSettings();
		await openGoals();
		const dialog = screen.getByRole("dialog", { name: "Calorie & Protein" });
		expect(within(dialog).getByLabelText(/training day/i)).toHaveValue(2600);
		expect(
			within(dialog).queryByRole("button", { name: /^close$/i }),
		).not.toBeInTheDocument();

		await userEvent.clear(within(dialog).getByLabelText(/rest day/i));
		await userEvent.type(within(dialog).getByLabelText(/rest day/i), "1900");
		fireEvent.keyDown(document, { key: "Escape" });

		await waitFor(() =>
			expect(saveGoals).toHaveBeenCalledWith({
				calorieTargetTraining: 2600,
				calorieTargetRest: 1900,
				proteinTarget: 180,
			}),
		);
		expect(await screen.findByText(/saved!/i)).toBeInTheDocument();
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("the steps goal sheet saves with Done in its header", async () => {
		const saveGoals = vi.fn().mockResolvedValue({});
		setupProfile({ saveGoals });
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /daily steps goal/i }),
		);
		const dialog = screen.getByRole("dialog", { name: "Daily Steps Goal" });
		await userEvent.clear(within(dialog).getByLabelText(/steps per day/i));
		await userEvent.type(
			within(dialog).getByLabelText(/steps per day/i),
			"9000",
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(saveGoals).toHaveBeenCalledWith({
				...DEFAULT_GOALS,
				stepsTarget: 9000,
			}),
		);
		expect(await screen.findByText(/saved!/i)).toBeInTheDocument();
	});
});

describe("Settings — data export & import", () => {
	it("disables export buttons when no data is available", () => {
		setupProfile();
		renderSettings();
		expect(
			screen.getByRole("button", { name: /export.*xlsx/i }),
		).toBeDisabled();
		expect(
			screen.getByRole("button", { name: /export.*json/i }),
		).toBeDisabled();
	});

	it("enables export buttons when there is data", () => {
		setupProfile();
		useWeightLog.mockReturnValue({
			data: [{ logDate: "2026-04-01", weightLbs: 180 }],
			refetch: vi.fn(),
		});
		renderSettings();
		expect(screen.getByRole("button", { name: /export.*xlsx/i })).toBeEnabled();
		expect(screen.getByRole("button", { name: /export.*json/i })).toBeEnabled();
	});

	it("triggers XLSX export when XLSX button clicked", async () => {
		setupProfile();
		useWeightLog.mockReturnValue({
			data: [{ logDate: "2026-04-01", weightLbs: 180 }],
			refetch: vi.fn(),
		});
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*xlsx/i }),
		);
		await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled());
	});

	it("triggers JSON download when JSON button clicked", async () => {
		setupProfile();
		useWeightLog.mockReturnValue({
			data: [{ logDate: "2026-04-01", weightLbs: 180 }],
			refetch: vi.fn(),
		});
		// jsdom needs URL.createObjectURL stubbed
		const createObjectURL = vi.fn(() => "blob:fake-url");
		const revokeObjectURL = vi.fn();
		global.URL.createObjectURL = createObjectURL;
		global.URL.revokeObjectURL = revokeObjectURL;
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);
		expect(createObjectURL).toHaveBeenCalled();
	});

	it("shows success status after a successful import", async () => {
		api.post.mockResolvedValue({
			data: {
				weightImported: 2,
				weightSkipped: 0,
				nutritionImported: 1,
				nutritionSkipped: 0,
				workoutsImported: 0,
				workoutsSkipped: 0,
			},
		});
		setupProfile();
		renderSettings();

		const fileInput = document.querySelector('input[type="file"]');
		expect(fileInput).toBeTruthy();

		const file = new File(
			[JSON.stringify({ totalStats: [], workouts: [] })],
			"data.json",
			{
				type: "application/json",
			},
		);
		await userEvent.upload(fileInput, file);

		await waitFor(() =>
			expect(screen.getByText(/imported/i)).toBeInTheDocument(),
		);
		expect(api.post).toHaveBeenCalledWith("/import", expect.any(Object));
	});

	it("shows error status when import fails", async () => {
		api.post.mockRejectedValue(new Error("bad payload"));
		setupProfile();
		renderSettings();

		const fileInput = document.querySelector('input[type="file"]');
		const file = new File(["not json"], "bad.json", {
			type: "application/json",
		});
		await userEvent.upload(fileInput, file);

		await waitFor(() =>
			expect(screen.getByText(/import failed/i)).toBeInTheDocument(),
		);
	});
});

describe("Settings — export in the iPhone app", () => {
	beforeEach(() => {
		platform.ios = true;
		navigator.share = vi.fn(() => Promise.resolve());
		setupProfile();
		useWeightLog.mockReturnValue({
			data: [{ logDate: "2026-04-01", weightLbs: 180 }],
			refetch: vi.fn(),
		});
		renderSettings();
	});

	afterEach(() => {
		platform.ios = false;
		delete navigator.share;
	});

	const tapExport = (type) =>
		userEvent.click(screen.getByRole("button", { name: `Export as ${type}` }));

	it.each([
		["JSON", "total-stats.json"],
		["XLSX", "total-stats.xlsx"],
	])("opens the share sheet with the %s file", async (type, fileName) => {
		await tapExport(type);
		await waitFor(() => expect(navigator.share).toHaveBeenCalledTimes(1));
		const [file] = navigator.share.mock.calls[0][0].files;
		expect(file.name).toBe(fileName);
		expect(file.size).toBeGreaterThan(0);
	});

	it("says nothing when the share sheet is closed, and says so when it fails", async () => {
		navigator.share.mockRejectedValueOnce(
			new DOMException("Cancelled", "AbortError"),
		);
		await tapExport("JSON");
		expect(navigator.share).toHaveBeenCalledTimes(1);
		expect(screen.queryByText(/couldn't export/i)).not.toBeInTheDocument();

		navigator.share.mockRejectedValueOnce(new Error("No room"));
		await tapExport("JSON");
		expect(await screen.findByText(/couldn't export/i)).toBeInTheDocument();
	});
});

describe("Settings — export progress", () => {
	const WEIGHT = [{ logDate: "2026-04-01", weightLbs: 180 }];
	const WORKOUT = [
		{
			sessionDate: "2026-04-01",
			exerciseSets: [
				{ exerciseName: "Squat", setNumber: 1, reps: 5, weightLbs: 225 },
			],
		},
	];
	let finishWorkouts;

	beforeEach(() => {
		platform.ios = true;
		navigator.share = vi.fn(() => Promise.resolve());
		setupProfile();
		useWeightLog.mockReturnValue({ data: WEIGHT, refetch: vi.fn() });
		// Workouts are still on their way when Export is tapped.
		useWorkouts.mockReturnValue({
			data: [],
			loading: true,
			refetch: () => new Promise((done) => (finishWorkouts = done)),
		});
	});

	afterEach(() => {
		platform.ios = false;
		delete navigator.share;
	});

	const exportButton = (type) =>
		screen.getByRole("button", { name: `Export as ${type}` });

	it("shows each step, and waits for everything before making the file", async () => {
		renderSettings();
		await userEvent.click(exportButton("JSON"));

		expect(await screen.findByText("Getting Workouts…")).toBeInTheDocument();
		expect(screen.getByText("4 of 5")).toBeInTheDocument();
		expect(
			screen.getByRole("progressbar", { name: /export/i }),
		).toHaveAttribute("aria-valuenow", "4");
		expect(exportButton("JSON")).toBeDisabled();
		expect(exportButton("XLSX")).toBeDisabled();
		expect(navigator.share).not.toHaveBeenCalled();

		useWorkouts.mockReturnValue({ data: WORKOUT, refetch: vi.fn() });
		finishWorkouts();
		await waitFor(() => expect(navigator.share).toHaveBeenCalledTimes(1));
		const [file] = navigator.share.mock.calls[0][0].files;
		const text = await new Promise((done) => {
			const reader = new FileReader();
			reader.onload = () => done(reader.result);
			reader.readAsText(file);
		});
		expect(JSON.parse(text).workouts[0]).toMatchObject({ Exercise: "Squat" });
		await waitFor(() =>
			expect(screen.queryByRole("progressbar")).not.toBeInTheDocument(),
		);
		expect(exportButton("JSON")).toBeEnabled();
	});

	it("names what couldn't be loaded instead of making an incomplete backup", async () => {
		renderSettings();
		await userEvent.click(exportButton("JSON"));
		useWorkouts.mockReturnValue({
			data: [],
			error: "Network Error",
			refetch: vi.fn(),
		});
		finishWorkouts();

		expect(
			await screen.findByText(/couldn't get your workouts/i),
		).toBeInTheDocument();
		expect(navigator.share).not.toHaveBeenCalled();
		expect(exportButton("JSON")).toBeEnabled();
	});

	it("offers Save File when iOS won't open the share sheet so long after the tap", async () => {
		useWorkouts.mockReturnValue({ data: WORKOUT, refetch: vi.fn() });
		navigator.share.mockRejectedValueOnce(
			new DOMException("Too late", "NotAllowedError"),
		);
		renderSettings();
		await userEvent.click(exportButton("XLSX"));

		const save = await screen.findByRole("button", { name: "Save File" });
		expect(screen.queryByText(/couldn't export/i)).not.toBeInTheDocument();
		await userEvent.click(save);
		await waitFor(() => expect(navigator.share).toHaveBeenCalledTimes(2));
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "Save File" }),
			).not.toBeInTheDocument(),
		);
	});

	it("says so when only the data saved on the device could be used", async () => {
		useWorkouts.mockReturnValue({
			data: WORKOUT,
			refetch: () => Promise.resolve(false),
		});
		renderSettings();
		await userEvent.click(exportButton("JSON"));
		expect(
			await screen.findByText(/saved on this device/i),
		).toBeInTheDocument();
		expect(navigator.share).toHaveBeenCalledTimes(1);
	});

	it("uses the saved data when the server takes too long to answer", async () => {
		useWorkouts.mockReturnValue({
			data: WORKOUT,
			refetch: () => new Promise(() => {}),
		});
		renderSettings();
		vi.useFakeTimers();
		try {
			fireEvent.click(exportButton("JSON"));
			await act(() => vi.advanceTimersByTimeAsync(9000));
			expect(navigator.share).not.toHaveBeenCalled();
			await act(() => vi.advanceTimersByTimeAsync(2000));
			expect(navigator.share).toHaveBeenCalledTimes(1);
			expect(screen.getByText(/saved on this device/i)).toBeInTheDocument();
		} finally {
			vi.useRealTimers();
		}
	});
});

const NUTRITION_DATA = [
	{
		logDate: "2026-04-01",
		dayType: "training",
		totalCalories: 1200,
		totalProtein: 80,
		meals: [
			{ id: 1, mealName: "Breakfast", calories: 500, proteinGrams: 30 },
			{ id: 2, mealName: "Lunch", calories: 700, proteinGrams: 50 },
		],
	},
];

describe("Settings — export handles nutrition meals", () => {
	beforeEach(() => {
		setupProfile();
		useNutrition.mockReturnValue({ data: NUTRITION_DATA, refetch: vi.fn() });
	});

	it("XLSX export creates three sheets including Nutrition", async () => {
		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*xlsx/i }),
		);
		await waitFor(() => {
			const sheetNames = XLSX.utils.book_append_sheet.mock.calls.map(
				(c) => c[2],
			);
			expect(sheetNames).toEqual(["Total Stats", "Workouts", "Nutrition"]);
		});
	});

	it("JSON export includes a nutrition key with per-meal rows", async () => {
		let capturedJson = null;
		const OrigBlob = global.Blob;
		global.Blob = class {
			constructor(data) {
				capturedJson = data[0];
			}
		};
		global.URL.createObjectURL = vi.fn(() => "blob:x");
		global.URL.revokeObjectURL = vi.fn();

		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);

		const parsed = JSON.parse(capturedJson);
		expect(parsed).toHaveProperty("nutrition");
		expect(parsed.nutrition).toHaveLength(2);
		expect(parsed.nutrition[0]).toMatchObject({
			Meal: "Breakfast",
			Calories: 500,
			Protein: 30,
			"Day Type": "Training",
		});
		expect(parsed.nutrition[1]).toMatchObject({
			Meal: "Lunch",
			Calories: 700,
			Protein: 50,
			"Day Type": "Training",
		});
		global.Blob = OrigBlob;
	});

	it("JSON export puts the meal label in its own Label column", async () => {
		useNutrition.mockReturnValue({
			data: [
				{
					...NUTRITION_DATA[0],
					meals: [
						{
							id: 1,
							mealLabel: "Breakfast",
							mealName: "Oatmeal",
							calories: 500,
							proteinGrams: 30,
						},
					],
				},
			],
			refetch: vi.fn(),
		});
		let capturedJson = null;
		const OrigBlob = global.Blob;
		global.Blob = class {
			constructor(data) {
				capturedJson = data[0];
			}
		};
		global.URL.createObjectURL = vi.fn(() => "blob:x");
		global.URL.revokeObjectURL = vi.fn();

		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);

		expect(JSON.parse(capturedJson).nutrition[0]).toMatchObject({
			Label: "Breakfast",
			Meal: "Oatmeal",
			Calories: 500,
		});
		global.Blob = OrigBlob;
	});

	it("JSON export carries each meal's restaurant in a Restaurant column", async () => {
		useNutrition.mockReturnValue({
			data: [
				{
					...NUTRITION_DATA[0],
					meals: [
						{
							id: 1,
							mealLabel: "Lunch",
							mealName: "Burrito bowl",
							restaurant: "Chipotle",
							calories: 900,
							proteinGrams: 50,
						},
						{
							id: 2,
							mealLabel: "Dinner",
							mealName: "Pasta",
							calories: 700,
							proteinGrams: 30,
						},
					],
				},
			],
			refetch: vi.fn(),
		});
		let capturedJson = null;
		const OrigBlob = global.Blob;
		global.Blob = class {
			constructor(data) {
				capturedJson = data[0];
			}
		};
		global.URL.createObjectURL = vi.fn(() => "blob:x");
		global.URL.revokeObjectURL = vi.fn();

		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);

		const rows = JSON.parse(capturedJson).nutrition;
		expect(rows[0]).toMatchObject({
			Meal: "Burrito bowl",
			Restaurant: "Chipotle",
		});
		expect(rows[1]).toMatchObject({ Meal: "Pasta", Restaurant: "" });
		global.Blob = OrigBlob;
	});

	it("nutrition totals in totalStats are still exported", async () => {
		let capturedJson = null;
		const OrigBlob = global.Blob;
		global.Blob = class {
			constructor(data) {
				capturedJson = data[0];
			}
		};
		global.URL.createObjectURL = vi.fn(() => "blob:x");
		global.URL.revokeObjectURL = vi.fn();

		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);

		const parsed = JSON.parse(capturedJson);
		const statsRow = parsed.totalStats.find(
			(r) => r.Date !== "" && r.Calories !== "",
		);
		expect(statsRow).toBeDefined();
		expect(statsRow.Calories).toBe(1200);
		expect(statsRow.Protein).toBe(80);
		global.Blob = OrigBlob;
	});
});

describe("Settings — export is lifts only", () => {
	beforeEach(() => {
		setupProfile();
		useWorkouts.mockReturnValue({
			data: [
				{
					sessionDate: "2026-04-01",
					exerciseSets: [
						{
							exerciseName: "Bench Press",
							setNumber: 1,
							reps: 8,
							weightLbs: "135",
							completed: true,
						},
					],
				},
			],
			refetch: vi.fn(),
		});
	});

	it("JSON export has no cardio section", async () => {
		let capturedJson = null;
		const OrigBlob = global.Blob;
		global.Blob = class {
			constructor(data) {
				capturedJson = data[0];
			}
		};
		global.URL.createObjectURL = vi.fn(() => "blob:x");
		global.URL.revokeObjectURL = vi.fn();

		renderSettings();
		await userEvent.click(
			screen.getByRole("button", { name: /export.*json/i }),
		);

		const parsed = JSON.parse(capturedJson);
		expect(parsed).not.toHaveProperty("cardio");
		expect(parsed.workouts.map((r) => r.Exercise)).toEqual(["Bench Press"]);
		global.Blob = OrigBlob;
	});
});

describe("Settings — privacy / data sharing", () => {
	it("links to the privacy policy", async () => {
		setupProfile();
		renderSettings();
		expect(
			await screen.findByRole("link", { name: /privacy policy/i }),
		).toHaveAttribute("href", "/privacy");
	});

	it("toggle starts as Off when shareData is false", async () => {
		setupProfile();
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("switch", { name: "Toggle data sharing" }),
			).toHaveAttribute("aria-checked", "false"),
		);
	});

	it("clicking the toggle calls PUT /profile/privacy with shareData true", async () => {
		api.put.mockResolvedValue({ data: { shareData: true } });
		setupProfile();
		renderSettings();

		await waitFor(() =>
			expect(screen.getByText(/show my lifts to friends/i)).toBeInTheDocument(),
		);

		const toggle = screen.getByRole("switch", { name: /toggle data sharing/i });
		await userEvent.click(toggle);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/privacy", {
				shareData: true,
				shareCalendar: false,
			}),
		);
	});

	it("flips at once while saving, without squeezing the row or dimming", async () => {
		let finish;
		api.put.mockReturnValue(new Promise((r) => (finish = r)));
		setupProfile();
		renderSettings();
		const toggle = await screen.findByRole("switch", {
			name: /toggle data sharing/i,
		});
		await userEvent.click(toggle);
		expect(toggle).toHaveAttribute("aria-checked", "true");
		expect(toggle).not.toBeDisabled();
		expect(toggle).toHaveAttribute("aria-busy", "true");
		expect(screen.getByText("Saving…")).toHaveClass("sr-only");
		await userEvent.click(toggle); // ignored until the save finishes
		expect(api.put).toHaveBeenCalledTimes(1);
		finish({ data: {} });
		await waitFor(() => expect(toggle).not.toHaveAttribute("aria-busy"));
	});

	it("reverts the toggle on PUT failure", async () => {
		api.put.mockRejectedValue({
			response: { data: { message: "Server error" } },
		});
		setupProfile();
		renderSettings();

		await waitFor(() =>
			expect(screen.getByText(/show my lifts to friends/i)).toBeInTheDocument(),
		);

		const toggle = screen.getByRole("switch", { name: /toggle data sharing/i });
		await userEvent.click(toggle);

		await waitFor(() =>
			expect(screen.getByText(/server error/i)).toBeInTheDocument(),
		);
	});

	it("shows shareData as On when API returns true", async () => {
		api.get.mockImplementation((url) => {
			if (url === "/profile/privacy")
				return Promise.resolve({
					data: { shareData: true, shareCalendar: false },
				});
			return Promise.resolve({ data: { email: "alice@example.com" } });
		});
		setupProfile();
		renderSettings();

		await waitFor(() =>
			expect(
				screen.getByRole("switch", { name: "Toggle data sharing" }),
			).toHaveAttribute("aria-checked", "true"),
		);
	});

	it("clicking the calendar toggle PUTs shareCalendar=true while preserving shareData", async () => {
		api.put.mockResolvedValue({
			data: { shareData: false, shareCalendar: true },
		});
		setupProfile();
		renderSettings();

		await waitFor(() =>
			expect(
				screen.getByText(/show my calendar to friends/i),
			).toBeInTheDocument(),
		);

		const toggle = screen.getByRole("switch", {
			name: /toggle calendar sharing/i,
		});
		await userEvent.click(toggle);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/privacy", {
				shareData: false,
				shareCalendar: true,
			}),
		);
	});

	it("shows shareCalendar as On when API returns true", async () => {
		api.get.mockImplementation((url) => {
			if (url === "/profile/privacy")
				return Promise.resolve({
					data: { shareData: false, shareCalendar: true },
				});
			return Promise.resolve({ data: { email: "alice@example.com" } });
		});
		setupProfile();
		renderSettings();

		await waitFor(() => {
			const toggle = screen.getByRole("switch", {
				name: /toggle calendar sharing/i,
			});
			expect(toggle).toHaveAttribute("aria-checked", "true");
		});
	});
});

describe("Settings — import refreshes every data type", () => {
	it("refetches steps after a successful import", async () => {
		const refetchSteps = vi.fn();
		useSteps.mockReturnValue({ data: [], refetch: refetchSteps });
		api.post.mockResolvedValue({
			data: {
				weightImported: 0,
				weightSkipped: 0,
				nutritionImported: 0,
				nutritionSkipped: 0,
				workoutsImported: 0,
				workoutsSkipped: 0,
				stepsImported: 3,
				stepsSkipped: 0,
			},
		});
		setupProfile();
		renderSettings();

		const file = new File([JSON.stringify({ totalStats: [] })], "data.json", {
			type: "application/json",
		});
		await userEvent.upload(document.querySelector('input[type="file"]'), file);

		await waitFor(() => expect(refetchSteps).toHaveBeenCalled());
	});
});

describe("Settings — switches work from the keyboard", () => {
	it("the data sharing switch toggles with the Space key", async () => {
		api.put.mockResolvedValue({});
		setupProfile();
		renderSettings();
		const toggle = await screen.findByRole("switch", {
			name: /toggle data sharing/i,
		});
		expect(toggle.tagName).toBe("BUTTON");

		toggle.focus();
		await userEvent.keyboard(" ");

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith(
				"/profile/privacy",
				expect.objectContaining({ shareData: true }),
			),
		);
	});

	it("keeps a privacy switch enabled but busy while its change is saving", async () => {
		let finish;
		api.put.mockReturnValue(new Promise((resolve) => (finish = resolve)));
		setupProfile();
		renderSettings();
		const toggle = await screen.findByRole("switch", {
			name: /toggle data sharing/i,
		});

		await userEvent.click(toggle);
		expect(toggle).toBeEnabled();
		expect(toggle).toHaveAttribute("aria-busy", "true");

		finish({});
		await waitFor(() => expect(toggle).not.toHaveAttribute("aria-busy"));
	});
});

describe("Settings — steps goal row", () => {
	it("shows the current steps goal, defaulting to 10,000", () => {
		setupProfile();
		renderSettings();
		expect(
			screen.getByRole("button", { name: /daily steps goal/i }),
		).toHaveTextContent("10,000 steps");
	});

	it("saves a new steps goal along with the other goals", async () => {
		const saveGoals = vi.fn().mockResolvedValue({});
		setupProfile({ saveGoals, goals: { ...DEFAULT_GOALS, stepsTarget: 8000 } });
		renderSettings();

		await userEvent.click(
			screen.getByRole("button", { name: /daily steps goal/i }),
		);
		const input = screen.getByLabelText(/steps per day/i);
		expect(input).toHaveValue(8000);
		await userEvent.clear(input);
		await userEvent.type(input, "12000");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(saveGoals).toHaveBeenCalledWith({
				...DEFAULT_GOALS,
				stepsTarget: 12000,
			}),
		);
		expect(await screen.findByText(/saved!/i)).toBeInTheDocument();
	});
});

describe("Settings — privacy load failure", () => {
	it("hides the switches and offers Retry when privacy fails to load", async () => {
		setupProfile();
		let calls = 0;
		api.get.mockImplementation((url) => {
			if (url === "/profile/privacy") {
				calls += 1;
				return calls === 1
					? Promise.reject(new Error("500"))
					: Promise.resolve({
							data: { shareData: true, shareCalendar: false },
						});
			}
			return Promise.resolve({ data: { email: "alice@example.com" } });
		});
		renderSettings();

		expect(
			await screen.findByText(/could not load privacy setting/i),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("switch", { name: /toggle data sharing/i }),
		).not.toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: /retry/i }));

		expect(
			await screen.findByRole("switch", { name: /toggle data sharing/i }),
		).toHaveAttribute("aria-checked", "true");
		expect(
			screen.queryByText(/could not load privacy setting/i),
		).not.toBeInTheDocument();
	});
});

// ── Sign in with Apple and accounts without a password ─────────────────────

function mockSignInMethods(methods) {
	api.get.mockImplementation((url) => {
		if (url === "/profile/sign-in") return Promise.resolve({ data: methods });
		if (url === "/profile/privacy")
			return Promise.resolve({
				data: { shareData: false, shareCalendar: false },
			});
		return Promise.resolve({ data: { email: "alice@example.com" } });
	});
}

const APPLE_CREDS = {
	identityToken: "id-token",
	authorizationCode: "auth-code",
	givenName: "",
	email: "",
};

describe("Settings — Apple ID", () => {
	afterEach(() => {
		ios.apple = false;
	});

	it("isn't shown on the website", async () => {
		mockSignInMethods({ appleConnected: false, passwordSet: true });
		setupProfile();
		renderSettings();
		await screen.findByText("alice@example.com");
		expect(screen.queryByText("Apple ID")).not.toBeInTheDocument();
	});

	it("connects the account to an Apple ID in the iPhone app", async () => {
		ios.apple = true;
		mockSignInMethods({ appleConnected: false, passwordSet: true });
		signInWithApple.mockResolvedValue(APPLE_CREDS);
		api.post.mockResolvedValue({
			data: { appleConnected: true, passwordSet: true },
		});
		setupProfile();
		renderSettings();

		await userEvent.click(
			await screen.findByRole("button", { name: /connect apple id/i }),
		);

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/profile/apple", {
				identityToken: "id-token",
				authorizationCode: "auth-code",
			}),
		);
		expect(await screen.findByText("Connected")).toBeInTheDocument();
	});

	it("shows Connected when the Apple ID is already connected", async () => {
		ios.apple = true;
		mockSignInMethods({ appleConnected: true, passwordSet: true });
		setupProfile();
		renderSettings();
		expect(await screen.findByText("Connected")).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /connect apple id/i }),
		).not.toBeInTheDocument();
	});

	it("shows the error when connecting fails", async () => {
		ios.apple = true;
		mockSignInMethods({ appleConnected: false, passwordSet: true });
		signInWithApple.mockResolvedValue(APPLE_CREDS);
		api.post.mockRejectedValue({
			response: {
				data: {
					message: "This Apple ID is already connected to another account.",
				},
			},
		});
		setupProfile();
		renderSettings();

		await userEvent.click(
			await screen.findByRole("button", { name: /connect apple id/i }),
		);

		expect(
			await screen.findByText(
				"This Apple ID is already connected to another account.",
			),
		).toBeInTheDocument();
	});

	it("does nothing when the person closes Apple's sheet", async () => {
		ios.apple = true;
		mockSignInMethods({ appleConnected: false, passwordSet: true });
		signInWithApple.mockResolvedValue(null);
		setupProfile();
		renderSettings();

		await userEvent.click(
			await screen.findByRole("button", { name: /connect apple id/i }),
		);

		expect(api.post).not.toHaveBeenCalled();
	});
});

describe("Settings — account created with Apple (no password)", () => {
	beforeEach(() => {
		mockSignInMethods({ appleConnected: true, passwordSet: false });
		setupProfile();
	});

	async function openRow(name) {
		const row = await screen.findByRole("button", { name });
		await waitFor(() => expect(row).toHaveTextContent(/not set|alice|@/i));
		await userEvent.click(row);
	}

	it("shows the password as not set", async () => {
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("Not set"),
		);
	});

	it("sets a password without asking for a current one", async () => {
		api.put.mockResolvedValue({ data: { username: "alice" } });
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("Not set"),
		);
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));

		expect(
			screen.queryByLabelText(/current password/i),
		).not.toBeInTheDocument();
		await userEvent.type(screen.getByLabelText(/^new password/i), "brandnew1");
		await userEvent.type(
			screen.getByLabelText(/confirm new password/i),
			"brandnew1",
		);
		await userEvent.click(
			screen.getByRole("button", { name: /set password/i }),
		);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/credentials", {
				newPassword: "brandnew1",
			}),
		);
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("••••••••"),
		);
	});

	it("changes the username without a password", async () => {
		api.put.mockResolvedValue({ data: { username: "bob" } });
		renderSettings();
		await openRow(/^username/i);

		expect(
			screen.queryByLabelText(/current password/i),
		).not.toBeInTheDocument();
		await userEvent.type(screen.getByLabelText(/new username/i), "bob");
		await userEvent.click(
			screen.getByRole("button", { name: /save username/i }),
		);

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/credentials", {
				newUsername: "bob",
			}),
		);
	});

	it("changes the email without checking a password", async () => {
		api.put.mockResolvedValue({ data: { email: "new@example.com" } });
		renderSettings();
		await openRow(/^email/i);

		expect(
			screen.queryByLabelText(/current password/i),
		).not.toBeInTheDocument();
		await userEvent.type(
			screen.getByLabelText(/new email/i),
			"new@example.com",
		);
		await userEvent.click(screen.getByRole("button", { name: /save email/i }));

		await waitFor(() =>
			expect(api.put).toHaveBeenCalledWith("/profile/email", {
				email: "new@example.com",
			}),
		);
		expect(api.post).not.toHaveBeenCalledWith(
			"/profile/verify-password",
			expect.anything(),
		);
	});

	it("deletes the account, and anything waiting to upload, after confirming with Apple", async () => {
		signInWithApple.mockResolvedValue(APPLE_CREDS);
		api.post.mockResolvedValue({});
		addChange({
			id: "1",
			method: "post",
			url: "/steps",
			body: { logDate: "2026-12-01", steps: 8500 },
		});
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("Not set"),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /delete account/i }),
		);

		expect(
			screen.queryByLabelText(/current password/i),
		).not.toBeInTheDocument();
		expect(screen.getByText(/confirm with apple/i)).toBeInTheDocument();
		await userEvent.click(
			screen.getByRole("button", { name: /permanently delete/i }),
		);

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/profile/delete-account", {
				appleIdentityToken: "id-token",
			}),
		);
		await waitFor(() =>
			expect(useAuthStore.getState().authenticated).toBe(false),
		);
		expect(useOutboxStore.getState().changes).toEqual([]);
		expect(localStorage.getItem("progresslog-outbox:alice")).toBeNull();
	});

	it("keeps the account when the Apple sheet is closed", async () => {
		signInWithApple.mockResolvedValue(null);
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("Not set"),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /delete account/i }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /permanently delete/i }),
		);

		expect(api.post).not.toHaveBeenCalledWith(
			"/profile/delete-account",
			expect.anything(),
		);
		expect(useAuthStore.getState().authenticated).toBe(true);
	});
});

describe("Settings — Face ID unlock", () => {
	afterEach(() => {
		ios.biometry = "none";
		ios.lock = false;
	});

	it("isn't shown on the website or without Face ID", async () => {
		setupProfile();
		renderSettings();
		await screen.findByText("alice@example.com");
		expect(screen.queryByText(/unlock with face id/i)).not.toBeInTheDocument();
	});

	it("turns on after Face ID succeeds", async () => {
		ios.biometry = "faceID";
		unlockWithBiometrics.mockResolvedValue(true);
		setupProfile();
		renderSettings();

		const toggle = await screen.findByRole("switch", {
			name: /unlock with face id/i,
		});
		expect(toggle).toHaveAttribute("aria-checked", "false");
		await userEvent.click(toggle);

		await waitFor(() => expect(setLockOn).toHaveBeenCalledWith(true));
		expect(toggle).toHaveAttribute("aria-checked", "true");
	});

	it("stays off when Face ID fails", async () => {
		ios.biometry = "faceID";
		unlockWithBiometrics.mockResolvedValue(false);
		setupProfile();
		renderSettings();

		const toggle = await screen.findByRole("switch", {
			name: /unlock with face id/i,
		});
		await userEvent.click(toggle);

		await waitFor(() => expect(unlockWithBiometrics).toHaveBeenCalled());
		expect(setLockOn).not.toHaveBeenCalled();
		expect(toggle).toHaveAttribute("aria-checked", "false");
	});

	it("turns off without asking for Face ID", async () => {
		ios.biometry = "faceID";
		ios.lock = true;
		setupProfile();
		renderSettings();

		const toggle = await screen.findByRole("switch", {
			name: /unlock with face id/i,
		});
		expect(toggle).toHaveAttribute("aria-checked", "true");
		await userEvent.click(toggle);

		expect(setLockOn).toHaveBeenCalledWith(false);
		expect(unlockWithBiometrics).not.toHaveBeenCalled();
		expect(toggle).toHaveAttribute("aria-checked", "false");
	});

	it("says Touch ID on phones with Touch ID", async () => {
		ios.biometry = "touchID";
		setupProfile();
		renderSettings();
		expect(
			await screen.findByRole("switch", { name: /unlock with touch id/i }),
		).toBeInTheDocument();
	});
});

describe("Settings — sign-in methods fail to load", () => {
	it("still asks for the current password", async () => {
		api.get.mockImplementation((url) => {
			if (url === "/profile/sign-in")
				return Promise.reject(new Error("offline"));
			if (url === "/profile/privacy")
				return Promise.resolve({
					data: { shareData: false, shareCalendar: false },
				});
			return Promise.resolve({ data: { email: "alice@example.com" } });
		});
		setupProfile();
		renderSettings();
		await screen.findByText("alice@example.com");
		await userEvent.click(screen.getByRole("button", { name: /^password/i }));
		expect(screen.getByLabelText(/current password/i)).toBeInTheDocument();
	});
});

describe("Settings — deleting an Apple account fails", () => {
	it("shows the error and keeps you signed in", async () => {
		mockSignInMethods({ appleConnected: true, passwordSet: false });
		setupProfile();
		signInWithApple.mockResolvedValue(APPLE_CREDS);
		api.post.mockRejectedValue({
			response: {
				data: { message: "That Apple ID isn't connected to this account." },
			},
		});
		renderSettings();
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /^password/i }),
			).toHaveTextContent("Not set"),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /delete account/i }),
		);
		await userEvent.click(
			screen.getByRole("button", { name: /permanently delete/i }),
		);

		expect(
			await screen.findByText("That Apple ID isn't connected to this account."),
		).toBeInTheDocument();
		expect(useAuthStore.getState().authenticated).toBe(true);
		expect(
			screen.getByRole("button", { name: /permanently delete/i }),
		).toBeEnabled();
	});
});

describe("Settings — notifications", () => {
	afterEach(() => {
		push.supported = false;
	});

	function withNotificationSettings(friends) {
		const base = api.get.getMockImplementation();
		api.get.mockImplementation((url) =>
			url === "/notifications/settings"
				? Promise.resolve({ data: { friends } })
				: base(url),
		);
	}

	it("isn't shown on the website", async () => {
		setupProfile();
		renderSettings();
		await screen.findByText("alice@example.com");
		expect(
			screen.queryByRole("switch", { name: /friend notifications/i }),
		).not.toBeInTheDocument();
	});

	it("turns friend notifications off and saves it", async () => {
		push.supported = true;
		withNotificationSettings(true);
		api.put.mockResolvedValue({ data: { friends: false } });
		setupProfile();
		renderSettings();

		const toggle = await screen.findByRole("switch", {
			name: /friend notifications/i,
		});
		await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
		await userEvent.click(toggle);

		expect(api.put).toHaveBeenCalledWith("/notifications/settings", {
			friends: false,
		});
		expect(toggle).toHaveAttribute("aria-checked", "false");
	});

	it("flips back and says so when saving fails", async () => {
		push.supported = true;
		withNotificationSettings(true);
		api.put.mockRejectedValue({ response: { status: 500 } });
		setupProfile();
		renderSettings();

		const toggle = await screen.findByRole("switch", {
			name: /friend notifications/i,
		});
		await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
		await userEvent.click(toggle);

		expect(
			await screen.findByText("Couldn't save the notification setting."),
		).toBeInTheDocument();
		expect(toggle).toHaveAttribute("aria-checked", "true");
	});
});
