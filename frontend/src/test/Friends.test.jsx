import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Community from "../pages/Community";
import BottomTabBar from "../components/layout/BottomTabBar";
import Sidebar from "../components/layout/Sidebar";
import { ToastProvider } from "../components/Toast";
import useAuthStore from "../store/authStore";
import { clearFetchCache } from "../hooks/useFetch";
import { tapLight, tapSuccess } from "../native/haptics";

vi.mock("../pages/Community.css", () => ({}));
vi.mock("../pages/SharedCalendar.css", () => ({}));
vi.mock("../components/layout/BottomTabBar.css", () => ({}));
vi.mock("../native/haptics", () => ({
	tapSelection: vi.fn(),
	tapDelete: vi.fn(),
	tapSuccess: vi.fn(),
	tapLight: vi.fn(),
}));

const push = vi.hoisted(() => ({
	enablePush: vi.fn(() => Promise.resolve(true)),
}));
vi.mock("../native/push", () => push);

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockDelete = vi.fn();
vi.mock("../api", () => ({
	default: {
		get: (...a) => mockGet(...a),
		post: (...a) => mockPost(...a),
		delete: (...a) => mockDelete(...a),
	},
}));

const BOARD = {
	totalUsers: 1,
	totalSessions: 1,
	totalSets: 1,
	prCount: 0,
	exercises: [
		{
			exerciseName: "Bench Press",
			totalSets: 1,
			participantCount: 1,
			entries: [
				{
					rank: 1,
					username: "kavin",
					bestWeight: 205,
					bestReps: 6,
					achievedDate: "2026-12-01",
					change: null,
				},
			],
		},
	],
	mostActive: [],
	activity: [],
	me: { sharing: true, standings: [] },
};

const NONE = {
	friends: [],
	incoming: [],
	sent: [],
	activity: [],
	blocked: [],
	badge: 0,
};

const HOUR = 60 * 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

const WITH_INVITES = {
	...NONE,
	incoming: [
		{ id: 7, username: "sam_squats", sentAt: ago(2 * HOUR) },
		{ id: 8, username: "maya_trains", sentAt: ago(26 * HOUR) },
	],
	activity: [{ username: "jordan.pr", at: ago(3 * 24 * HOUR), seen: false }],
	badge: 3,
};

const WITH_FRIENDS = {
	...NONE,
	friends: [
		{ username: "jordan.pr", since: "2026-12-04T10:00:00Z" },
		{ username: "maya_trains", since: "2026-11-02T10:00:00Z" },
	],
	sent: [{ id: 9, username: "sam_squats", sentAt: ago(2 * 24 * HOUR) }],
	blocked: [{ username: "spammer" }],
};

let friendsData;
let lookups;

function server({ friends = NONE, lookup = {} } = {}) {
	friendsData = friends;
	lookups = lookup;
	mockGet.mockImplementation((url, config) => {
		if (url === "/friends") return Promise.resolve({ data: friendsData });
		if (url === "/friends/lookup") {
			const name = config.params.username.toLowerCase();
			const hit = lookups[name];
			return hit
				? Promise.resolve({ data: hit })
				: Promise.reject({
						response: {
							status: 404,
							data: {
								message: `No one has the username “${config.params.username}”. Check the spelling with your friend.`,
							},
						},
					});
		}
		if (url === "/shared-calendar")
			return Promise.resolve({ data: { totalUsers: 1, entries: [] } });
		return Promise.resolve({ data: BOARD });
	});
	mockPost.mockResolvedValue({ status: 204, data: {} });
	mockDelete.mockResolvedValue({ status: 204, data: {} });
}

function renderCommunity(entry = "/community") {
	return render(
		<MemoryRouter initialEntries={[entry]}>
			<ToastProvider>
				<Community />
			</ToastProvider>
		</MemoryRouter>,
	);
}

async function openTab(user, name) {
	const view = await screen.findByRole("group", { name: "View" });
	await user.click(within(view).getByRole("button", { name }));
}

async function openBell(user) {
	await user.click(
		await screen.findByRole("button", { name: /^Notifications/ }),
	);
	return screen.findByRole("dialog", { name: "Notifications" });
}

async function openAddFriend(user) {
	const sheet = await openBell(user);
	await user.click(within(sheet).getByRole("button", { name: /add friend/i }));
	return screen.findByRole("dialog", { name: "Add Friend" });
}

async function find(user, sheet, name) {
	await user.type(within(sheet).getByLabelText("Username"), name);
	await user.click(within(sheet).getByRole("button", { name: "Find" }));
}

beforeEach(() => {
	vi.clearAllMocks();
	clearFetchCache();
	localStorage.clear();
	useAuthStore.setState({ authenticated: true, username: "kavin" });
});

// ── The bell ─────────────────────────────────────────────────────────────────

describe("Friends — the bell", () => {
	it("sits by the Community title with the count of new things", async () => {
		server({ friends: WITH_INVITES });
		renderCommunity();
		expect(
			await screen.findByRole("button", { name: "Notifications, 3 new" }),
		).toBeInTheDocument();
	});

	it("shows no count when there's nothing new", async () => {
		server();
		renderCommunity();
		expect(
			await screen.findByRole("button", { name: "Notifications" }),
		).toBeInTheDocument();
	});

	it("lists invitations and who accepted yours, and marks them seen", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_INVITES });
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications, 3 new" });
		const sheet = await openBell(user);
		const invites = within(sheet).getByRole("region", { name: "Invitations" });
		expect(within(invites).getByText("sam_squats")).toBeInTheDocument();
		expect(
			within(invites).getByText("wants to be friends · 2h"),
		).toBeInTheDocument();
		expect(
			within(invites).getByText("wants to be friends · 1d"),
		).toBeInTheDocument();
		expect(
			within(sheet).getByText("jordan.pr accepted your invite"),
		).toBeInTheDocument();
		expect(mockPost).toHaveBeenCalledWith("/friends/seen");
	});

	it("opening it asks to turn on notifications", async () => {
		const user = userEvent.setup();
		server();
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications" });
		expect(push.enablePush).not.toHaveBeenCalled();
		await openBell(user);
		expect(push.enablePush).toHaveBeenCalled();
	});

	it("opens by itself when a notification was tapped", async () => {
		server({ friends: WITH_INVITES });
		renderCommunity({
			pathname: "/community",
			state: { sheet: "notifications" },
		});
		expect(
			await screen.findByRole("dialog", { name: "Notifications" }),
		).toBeInTheDocument();
	});

	it("Accept makes you friends", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_INVITES });
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications, 3 new" });
		const sheet = await openBell(user);
		friendsData = {
			...NONE,
			friends: [{ username: "sam_squats", since: new Date().toISOString() }],
		};
		await user.click(
			within(sheet).getByRole("button", {
				name: "Accept invite from sam_squats",
			}),
		);
		expect(mockPost).toHaveBeenCalledWith("/friends/invites/7/accept");
		expect(
			await screen.findByText("You and sam_squats are now friends."),
		).toBeInTheDocument();
	});

	it("✕ declines quietly", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_INVITES });
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications, 3 new" });
		const sheet = await openBell(user);
		await user.click(
			within(sheet).getByRole("button", {
				name: "Decline invite from maya_trains",
			}),
		);
		expect(mockPost).toHaveBeenCalledWith("/friends/invites/8/decline");
	});

	it("an answered invite shows ✓ Friends or slides away, then leaves the list", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_INVITES });
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications, 3 new" });
		const sheet = await openBell(user);
		const invites = within(sheet).getByRole("region", { name: "Invitations" });

		await user.click(
			within(sheet).getByRole("button", {
				name: "Accept invite from sam_squats",
			}),
		);
		friendsData = { ...WITH_INVITES, incoming: [WITH_INVITES.incoming[1]] };
		expect(await within(invites).findByText("Friends")).toBeInTheDocument();
		expect(tapSuccess).toHaveBeenCalled();
		expect(
			within(sheet).queryByRole("button", {
				name: "Decline invite from sam_squats",
			}),
		).not.toBeInTheDocument();
		await waitFor(
			() => expect(within(invites).queryByText("sam_squats")).toBeNull(),
			{ timeout: 3000 },
		);

		await user.click(
			within(sheet).getByRole("button", {
				name: "Decline invite from maya_trains",
			}),
		);
		expect(tapLight).toHaveBeenCalled();
		friendsData = { ...WITH_INVITES, incoming: [] };
		await waitFor(
			() => expect(within(sheet).queryByText("maya_trains")).toBeNull(),
			{ timeout: 3000 },
		);
	});

	it("an invite that fails to save comes back to answer again", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_INVITES });
		renderCommunity();
		await screen.findByRole("button", { name: "Notifications, 3 new" });
		const sheet = await openBell(user);
		mockPost.mockRejectedValueOnce({ response: { status: 500, data: {} } });
		await user.click(
			within(sheet).getByRole("button", {
				name: "Accept invite from sam_squats",
			}),
		);
		expect(
			await screen.findByText("Couldn't answer the invite. Try again."),
		).toBeInTheDocument();
		expect(
			within(sheet).getByRole("button", {
				name: "Accept invite from sam_squats",
			}),
		).toBeEnabled();
		expect(within(sheet).queryByText("Friends")).not.toBeInTheDocument();
	});

	it("the Community tab shows the count it's given", () => {
		render(
			<MemoryRouter initialEntries={["/today"]}>
				<BottomTabBar communityBadge={3} />
			</MemoryRouter>,
		);
		expect(
			screen.getByRole("link", { name: "Community, 3 new" }),
		).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Today" })).toBeInTheDocument();
	});

	it("the sidebar's Community link shows the count, capped at 99+", () => {
		render(
			<MemoryRouter initialEntries={["/today"]}>
				<Sidebar communityBadge={120} />
			</MemoryRouter>,
		);
		const link = screen.getByRole("link", { name: "Community, 120 new" });
		expect(within(link).getByText("99+")).toBeInTheDocument();
	});
});

// ── Adding a friend ──────────────────────────────────────────────────────────

describe("Friends — adding a friend", () => {
	const SAM = {
		username: "sam_squats",
		memberSince: "2026-03-14",
		relation: "NONE",
		inviteId: null,
	};

	it("finds them by username, shows who it is, then sends the invite", async () => {
		const user = userEvent.setup();
		server({ lookup: { sam_squats: SAM } });
		renderCommunity();
		const sheet = await openAddFriend(user);
		await find(user, sheet, "Sam_Squats");
		expect(mockGet).toHaveBeenCalledWith("/friends/lookup", {
			params: { username: "Sam_Squats" },
		});
		expect(await within(sheet).findByText("sam_squats")).toBeInTheDocument();
		expect(
			within(sheet).getByText("Member since March 2026"),
		).toBeInTheDocument();
		mockPost.mockResolvedValueOnce({ status: 201, data: { id: 3 } });
		await user.click(
			within(sheet).getByRole("button", { name: "Send Invite" }),
		);
		expect(mockPost).toHaveBeenCalledWith("/friends/invites", {
			username: "sam_squats",
		});
		expect(
			await screen.findByText("Invite sent to sam_squats"),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: "Add Friend" }),
			).not.toBeInTheDocument(),
		);
	});

	it("Undo on the toast cancels the invite", async () => {
		const user = userEvent.setup();
		server({ lookup: { sam_squats: SAM } });
		renderCommunity();
		const sheet = await openAddFriend(user);
		await find(user, sheet, "sam_squats");
		mockPost.mockResolvedValueOnce({ status: 201, data: { id: 3 } });
		await user.click(
			await within(sheet).findByRole("button", { name: "Send Invite" }),
		);
		await user.click(await screen.findByRole("button", { name: "Undo" }));
		expect(mockDelete).toHaveBeenCalledWith("/friends/invites/3");
	});

	it("says when no one has that username, and sends nothing", async () => {
		const user = userEvent.setup();
		server();
		renderCommunity();
		const sheet = await openAddFriend(user);
		await find(user, sheet, "samsquat");
		expect(
			await within(sheet).findByText(
				"No one has the username “samsquat”. Check the spelling with your friend.",
			),
		).toBeInTheDocument();
		expect(
			within(sheet).queryByRole("button", { name: "Send Invite" }),
		).not.toBeInTheDocument();
		expect(mockPost).not.toHaveBeenCalledWith(
			"/friends/invites",
			expect.anything(),
		);
	});

	it("Find stays off until something is typed", async () => {
		const user = userEvent.setup();
		server();
		renderCommunity();
		const sheet = await openAddFriend(user);
		expect(within(sheet).getByRole("button", { name: "Find" })).toBeDisabled();
	});

	it("says That's you for your own username", async () => {
		const user = userEvent.setup();
		server({
			lookup: {
				kavin: {
					username: "kavin",
					memberSince: "2025-01-01",
					relation: "SELF",
				},
			},
		});
		renderCommunity();
		const sheet = await openAddFriend(user);
		await find(user, sheet, "kavin");
		expect(await within(sheet).findByText("That's you.")).toBeInTheDocument();
	});

	it("shows Friends, a sent invite or an invite to accept instead of Send", async () => {
		const user = userEvent.setup();
		server({
			lookup: {
				"jordan.pr": {
					username: "jordan.pr",
					memberSince: "2025-06-01",
					relation: "FRIENDS",
				},
				sam_squats: { ...SAM, relation: "SENT", inviteId: 9 },
				alexlifts: {
					username: "alexlifts",
					memberSince: "2025-06-01",
					relation: "RECEIVED",
					inviteId: 11,
				},
			},
		});
		renderCommunity();
		const sheet = await openAddFriend(user);
		const field = within(sheet).getByLabelText("Username");

		await find(user, sheet, "jordan.pr");
		expect(await within(sheet).findByText("✓ Friends")).toBeInTheDocument();

		await user.clear(field);
		await find(user, sheet, "sam_squats");
		expect(await within(sheet).findByText("Invite Sent")).toBeInTheDocument();
		await user.click(
			within(sheet).getByRole("button", { name: "Cancel Invite" }),
		);
		expect(mockDelete).toHaveBeenCalledWith("/friends/invites/9");

		await user.clear(field);
		await find(user, sheet, "alexlifts");
		await user.click(
			await within(sheet).findByRole("button", { name: "Accept" }),
		);
		expect(mockPost).toHaveBeenCalledWith("/friends/invites/11/accept");
	});

	it("shows the server's message when an invite can't be sent", async () => {
		const user = userEvent.setup();
		server({ lookup: { sam_squats: SAM } });
		renderCommunity();
		const sheet = await openAddFriend(user);
		await find(user, sheet, "sam_squats");
		mockPost.mockRejectedValueOnce({
			response: {
				data: {
					message:
						"You have 20 invites waiting. Cancel some or wait for answers.",
				},
			},
		});
		await user.click(
			await within(sheet).findByRole("button", { name: "Send Invite" }),
		);
		expect(
			await within(sheet).findByText(
				"You have 20 invites waiting. Cancel some or wait for answers.",
			),
		).toBeInTheDocument();
	});
});

// ── The Friends tab ──────────────────────────────────────────────────────────

describe("Friends — the Friends tab", () => {
	it("is the third tab, listing friends, sent invites and blocked people", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		const view = await screen.findByRole("group", { name: "View" });
		expect(
			within(view)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["Calendar", "Leaderboard", "Friends"]);
		await openTab(user, "Friends");
		const list = await screen.findByRole("region", { name: "2 friends" });
		expect(within(list).getByText("jordan.pr")).toBeInTheDocument();
		expect(within(list).getByText("Friends since Dec 4")).toBeInTheDocument();
		const sent = screen.getByRole("region", { name: "Sent" });
		expect(within(sent).getByText("sam_squats")).toBeInTheDocument();
		expect(screen.getByRole("region", { name: "Blocked" })).toBeInTheDocument();
	});

	it("cancels a sent invite", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Friends");
		await user.click(
			await screen.findByRole("button", {
				name: "Cancel invite to sam_squats",
			}),
		);
		expect(mockDelete).toHaveBeenCalledWith("/friends/invites/9");
	});

	it("unblocks someone", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Friends");
		await user.click(
			await screen.findByRole("button", { name: "Unblock spammer" }),
		);
		expect(mockDelete).toHaveBeenCalledWith("/friends/blocks/spammer");
	});

	it("says how to start when you have no friends", async () => {
		const user = userEvent.setup();
		server();
		renderCommunity();
		await openTab(user, "Friends");
		expect(await screen.findByText("No friends yet")).toBeInTheDocument();
	});

	it("removing a friend offers Undo", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Friends");
		await user.click(
			await screen.findByRole("button", { name: /^maya_trains/ }),
		);
		const sheet = await screen.findByRole("dialog", { name: "maya_trains" });
		await user.click(
			within(sheet).getByRole("button", { name: "Remove Friend" }),
		);
		expect(mockDelete).toHaveBeenCalledWith("/friends/maya_trains");
		expect(await screen.findByText("Removed maya_trains")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Undo" }));
		expect(mockPost).toHaveBeenCalledWith("/undo");
	});

	it("blocks a friend", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Friends");
		await user.click(
			await screen.findByRole("button", { name: /^maya_trains/ }),
		);
		const sheet = await screen.findByRole("dialog", { name: "maya_trains" });
		await user.click(
			within(sheet).getByRole("button", { name: "Block maya_trains" }),
		);
		expect(mockPost).toHaveBeenCalledWith("/friends/blocks", {
			username: "maya_trains",
		});
	});

	it("reports a friend with a reason", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Friends");
		await user.click(
			await screen.findByRole("button", { name: /^maya_trains/ }),
		);
		const sheet = await screen.findByRole("dialog", { name: "maya_trains" });
		await user.click(
			within(sheet).getByRole("button", { name: "Report maya_trains" }),
		);
		const report = await screen.findByRole("dialog", {
			name: "Report maya_trains",
		});
		await user.click(within(report).getByLabelText("Harassment"));
		await user.click(within(report).getByRole("button", { name: "Send" }));
		expect(mockPost).toHaveBeenCalledWith("/friends/reports", {
			username: "maya_trains",
			reason: "Harassment",
		});
		expect(
			await screen.findByText("Thanks. maya_trains is reported and blocked."),
		).toBeInTheDocument();
	});
});

// ── Friends-only boards ──────────────────────────────────────────────────────

describe("Friends — friends-only Community", () => {
	it("with no friends, the leaderboard asks you to add some", async () => {
		const user = userEvent.setup();
		server();
		renderCommunity();
		await openTab(user, "Leaderboard");
		expect(
			await screen.findByText("Add friends to compare lifts"),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Add Friend" }));
		expect(
			await screen.findByRole("dialog", { name: "Add Friend" }),
		).toBeInTheDocument();
	});

	it("with no friends, the calendar asks you to add some", async () => {
		server();
		renderCommunity();
		expect(
			await screen.findByText("Add friends to see when they train"),
		).toBeInTheDocument();
	});

	it("with friends, there's no prompt", async () => {
		const user = userEvent.setup();
		server({ friends: WITH_FRIENDS });
		renderCommunity();
		await openTab(user, "Leaderboard");
		await screen.findByRole("list", { name: "Bench Press leaderboard" });
		expect(
			screen.queryByText("Add friends to compare lifts"),
		).not.toBeInTheDocument();
	});

	it("says once that Community is friends-only now", async () => {
		const user = userEvent.setup();
		server();
		const { unmount } = renderCommunity();
		expect(
			await screen.findByText("Community is friends-only now"),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(
			screen.queryByText("Community is friends-only now"),
		).not.toBeInTheDocument();
		unmount();
		renderCommunity();
		await screen.findByRole("group", { name: "View" });
		expect(
			screen.queryByText("Community is friends-only now"),
		).not.toBeInTheDocument();
	});
});

describe("Friends — signed out", () => {
	it("shows a pitch instead of any leaderboard", async () => {
		useAuthStore.setState({ authenticated: false, username: null });
		server();
		renderCommunity();
		expect(
			screen.getByRole("heading", { name: "Log lifts. Beat your friends." }),
		).toBeInTheDocument();
		expect(
			screen.getAllByRole("link", { name: "Create Free Account" }).length,
		).toBeGreaterThan(0);
		expect(mockGet).not.toHaveBeenCalledWith("/leaderboard", expect.anything());
		expect(screen.queryByRole("list", { name: / leaderboard$/ })).toBeNull();
	});
});
