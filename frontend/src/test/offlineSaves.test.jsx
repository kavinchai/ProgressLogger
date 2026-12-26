// Saving with no connection, end to end: the real api client, queue and
// useFetch against a small fake server.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import api from "../api";
import { startSync, syncChanges } from "../api/sync";
import useFetch, { refreshEndpoint } from "../hooks/useFetch";
import useAuthStore from "../store/authStore";
import useNetworkStore from "../store/networkStore";
import useOutboxStore from "../store/outboxStore";
import { errorMessage } from "../utils/errors";

const DAY = "2026-04-01";
let server; // { online, requests, reply(config) }
let stopSync;

const networkError = () =>
	Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });
const httpError = (status, message) =>
	Object.assign(new Error(`HTTP ${status}`), {
		response: { status, data: { message } },
	});
const writes = () => server.requests.filter((r) => r.method !== "get");
const waiting = () => useOutboxStore.getState().changes;

beforeEach(() => {
	server = {
		online: true,
		requests: [],
		data: { "/weight": [], "/steps": [], "/nutrition": [], "/workouts": [] },
		nextId: 100,
		reply: null, // a test's own answer to a write
	};
	vi.spyOn(axios, "getAdapter").mockReturnValue(async (config) => {
		if (!server.online) throw networkError();
		if (server.unavailable) throw httpError(503, "Server trouble.");
		const body = config.data ? JSON.parse(config.data) : undefined;
		server.requests.push({ method: config.method, url: config.url, body });
		if (config.method === "get" && server.down) throw httpError(500);
		if (config.method === "get") {
			const data = server.data[config.url] ?? [];
			await server.slowLoad;
			return { status: 200, data, config };
		}
		const data = (await server.reply?.(config, body)) ?? {
			id: server.nextId++,
		};
		return { status: 200, data, config };
	});
	act(() => useAuthStore.getState().login("alice"));
	stopSync = startSync();
});

afterEach(() => {
	stopSync();
	act(() => useAuthStore.getState().logout());
	vi.restoreAllMocks();
});

async function show(endpoint) {
	const view = renderHook(() => useFetch(endpoint));
	await waitFor(() => expect(view.result.current.loading).toBe(false));
	return view.result;
}

// No connection at all, which the phone knows.
function goOffline() {
	server.online = false;
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	act(() => useNetworkStore.setState({ offline: true }));
}

function connect() {
	server.online = true;
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
}

async function goOnline() {
	connect();
	act(() => useNetworkStore.setState({ offline: false }));
	await waitFor(() => expect(waiting()).toEqual([]));
}

describe("saving offline", () => {
	it("shows the change at once, keeps it on the phone, and uploads it when back online", async () => {
		const steps = await show("/steps");
		goOffline();
		await act(() => api.post("/steps", { logDate: DAY, steps: 8500 }));

		expect(steps.current.data).toMatchObject([{ logDate: DAY, steps: 8500 }]);
		expect(localStorage.getItem("progresslog-outbox:alice")).toContain("8500");
		expect(writes()).toEqual([]);

		server.data["/steps"] = [{ id: 100, logDate: DAY, steps: 8500 }];
		await goOnline();
		expect(writes()).toEqual([
			{ method: "post", url: "/steps", body: { logDate: DAY, steps: 8500 } },
		]);
		await waitFor(() =>
			expect(steps.current.data).toEqual(server.data["/steps"]),
		);
	});

	it("saves when the connection drops in the middle of a save", async () => {
		const weight = await show("/weight");
		server.online = false; // the app doesn't know yet
		await act(() => api.post("/weight", { logDate: DAY, weightLbs: 180 }));
		expect(weight.current.data).toMatchObject([{ weightLbs: 180 }]);
		expect(useNetworkStore.getState().offline).toBe(true);
	});

	it("treats a server that's temporarily unavailable like being offline", async () => {
		server.data["/steps"] = [{ id: 1, logDate: "2026-03-31", steps: 4000 }];
		const steps = await show("/steps");
		server.unavailable = true;
		await act(() => refreshEndpoint("/steps"));
		expect(steps.current).toMatchObject({
			error: null,
			data: [{ steps: 4000 }],
		});
		expect(useAuthStore.getState().authenticated).toBe(true);

		// The server didn't delete it, so Undo needs nothing from it.
		await act(() => api.delete("/steps/1"));
		expect(steps.current.data).toEqual([]);
		await act(() => api.post("/undo"));
		expect(steps.current.data).toHaveLength(1);

		await act(() => api.post("/steps", { logDate: DAY, steps: 8500 }));
		expect(steps.current.data).toHaveLength(2);
		expect(useNetworkStore.getState().offline).toBe(false);
		// What can't wait says what's wrong, not that the phone is offline.
		const error = await api.put("/profile/goals", {}).catch((ex) => ex);
		expect(errorMessage(error, "Failed to save.")).toBe("Server trouble.");

		server.unavailable = false;
		await act(() => syncChanges());
		expect(waiting()).toEqual([]);
		expect(writes()).toEqual([
			{ method: "post", url: "/steps", body: { logDate: DAY, steps: 8500 } },
		]);
	});

	it("keeps changes to workout templates, and uploads them later", async () => {
		server.data["/workout-templates"] = [{ name: "Push", exercises: ["Dips"] }];
		const list = await show("/workout-templates");
		const templates = [{ name: "Push", exercises: ["Dips", "Flys"] }];
		goOffline();
		await act(() => api.put("/workout-templates", { templates }));
		expect(list.current.data).toEqual(templates);
		await goOnline();
		expect(writes()).toEqual([
			{ method: "put", url: "/workout-templates", body: { templates } },
		]);
	});

	it("still refuses what needs a connection", async () => {
		goOffline();
		await expect(api.put("/profile/goals", {})).rejects.toMatchObject({
			code: "ERR_NETWORK",
		});
		expect(waiting()).toEqual([]);
	});

	it("uploads in order, swapping temporary ids for the server's", async () => {
		const nutrition = await show("/nutrition");
		goOffline();
		let day, logged;
		await act(async () => {
			day = await api.post("/nutrition", { logDate: DAY, dayType: "training" });
			logged = await api.post(`/nutrition/${day.data.id}/meals`, {
				mealName: "Soup",
				calories: 300,
				proteinGrams: 20,
			});
			await api.put(
				`/nutrition/${day.data.id}/meals/${logged.data.meals[0].id}`,
				{ mealName: "Soup", calories: 350, proteinGrams: 20 },
			);
		});
		expect(nutrition.current.data[0].totalCalories).toBe(350);

		server.reply = (config, body) =>
			config.url === "/nutrition"
				? { id: 7, meals: [] }
				: { id: 7, meals: [{ ...body, id: 42 }] };
		await goOnline();
		expect(writes().map((r) => `${r.method} ${r.url}`)).toEqual([
			"post /nutrition",
			"post /nutrition/7/meals",
			"put /nutrition/7/meals/42",
		]);
		expect(writes()[1].body.clientId).toBeTruthy();

		// A sheet still open from before the upload holds the temporary id.
		await act(() =>
			api.delete(`/nutrition/${day.data.id}/meals/${logged.data.meals[0].id}`),
		);
		expect(writes().at(-1).url).toBe("/nutrition/7/meals/42");
	});

	it("sends a new workout with the same id again when the reply was lost", async () => {
		await show("/workouts");
		server.reply = () => {
			server.reply = null;
			throw networkError(); // saved, but the answer never arrived
		};
		const workout = { sessionDate: DAY, sessionName: "Push", exercises: [] };
		await act(() => api.post("/workouts", workout));
		await goOnline();
		const ids = writes().map((r) => r.body.clientId);
		expect(ids).toHaveLength(2);
		expect(ids[0]).toBeTruthy();
		expect(ids[0]).toBe(ids[1]);
	});

	it("Undo takes back a delete that hasn't been uploaded", async () => {
		server.data["/steps"] = [{ id: 9, logDate: DAY, steps: 5000 }];
		const steps = await show("/steps");
		goOffline();
		await act(() => api.delete("/steps/9"));
		expect(steps.current.data).toEqual([]);
		await act(() => api.post("/undo"));
		expect(steps.current.data).toMatchObject([{ id: 9, steps: 5000 }]);
		expect(waiting()).toEqual([]);
	});

	it("Undo doesn't pretend when the delete may have reached the server", async () => {
		server.data["/steps"] = [{ id: 9, logDate: DAY, steps: 5000 }];
		const steps = await show("/steps");
		// Deleted, but the answer never arrived; then no connection at all.
		server.reply = () => {
			server.online = false;
			throw networkError();
		};
		await act(() => api.delete("/steps/9"));
		await expect(act(() => api.post("/undo"))).rejects.toMatchObject({
			code: "ERR_NETWORK",
		});
		expect(steps.current.data).toEqual([]);
		expect(waiting()).toHaveLength(1);

		// Already gone there: nothing to report.
		server.reply = () => {
			throw httpError(404);
		};
		await goOnline();
		expect(useOutboxStore.getState().rejected).toBe(0);
	});

	it("Undo still works after the app has checked for a connection", async () => {
		server.data["/steps"] = [{ id: 9, logDate: DAY, steps: 5000 }];
		const steps = await show("/steps");
		goOffline();
		await act(() => api.delete("/steps/9"));
		await act(async () => syncChanges({ always: true }));
		await act(() => api.post("/undo"));
		expect(steps.current.data).toHaveLength(1);
		expect(waiting()).toEqual([]);
	});

	it.each([
		["while it was being saved", false],
		["while it was being uploaded", true],
	])(
		"Undo doesn't pretend when the connection dropped %s",
		async (_, queued) => {
			await show("/steps");
			if (queued) {
				goOffline();
				await act(() => api.delete("/steps/9"));
				connect();
			}
			server.reply = () => {
				vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
				throw networkError();
			};
			await act(async () =>
				queued ? void syncChanges() : await api.delete("/steps/9"),
			);
			await expect(act(() => api.post("/undo"))).rejects.toThrow();
			expect(waiting()).toHaveLength(1);
		},
	);

	it("Undo goes to the server when the latest delete did", async () => {
		await show("/steps");
		goOffline();
		await act(() => api.delete("/steps/9"));
		server.reply = ({ url }) => {
			if (url === "/steps/9") throw httpError(503);
		};
		connect();
		await act(() => api.delete("/friends/bob"));
		await act(() => api.post("/undo"));
		expect(writes().at(-1).url).toBe("/undo");
		expect(waiting()).toHaveLength(1);
		server.reply = null;
	});

	it("keeps a save that gets no answer in 5 seconds, even when the request itself never gives up", async () => {
		const steps = await show("/steps");
		server.reply = () => new Promise(() => {});
		vi.useFakeTimers();
		try {
			let done = false;
			act(() => {
				api
					.post("/steps", { logDate: DAY, steps: 8500 })
					.then(() => (done = true));
			});
			await act(() => vi.advanceTimersByTimeAsync(4000));
			expect(done).toBe(false);
			await act(() => vi.advanceTimersByTimeAsync(1500));
			expect(done).toBe(true);
			// The upload that follows gives up too.
			await act(() => vi.advanceTimersByTimeAsync(15000));
			expect(useOutboxStore.getState().uploading).toBeNull();
		} finally {
			vi.useRealTimers();
		}
		expect(steps.current.data).toMatchObject([{ steps: 8500 }]);
		expect(waiting()).toHaveLength(1);
	});

	it("makes room for a change when the phone's storage is full of saved data", async () => {
		server.data["/progress/strength"] = [{ exerciseName: "Squats" }];
		await show("/progress/strength");
		const steps = await show("/steps");
		goOffline();
		const setItem = Storage.prototype.setItem;
		const full = () =>
			Object.keys(localStorage).some((k) => k.endsWith(":/progress/strength"));
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (k, v) {
			if (full()) throw new DOMException("full", "QuotaExceededError");
			setItem.call(this, k, v);
		});
		await act(() => api.post("/steps", { logDate: DAY, steps: 8500 }));
		expect(steps.current.data).toMatchObject([{ steps: 8500 }]);
		expect(waiting()).toHaveLength(1);
	});
});

describe("uploading", () => {
	async function logStepsOffline(...counts) {
		goOffline();
		for (const [i, steps] of counts.entries())
			await act(() =>
				api.post("/steps", { logDate: `2026-04-0${i + 1}`, steps }),
			);
	}

	it("keeps changes through an expired sign-in, and never gives them to another user", async () => {
		await logStepsOffline(8500);
		connect();
		server.reply = () => {
			throw httpError(401);
		};
		act(() => useNetworkStore.setState({ offline: false }));
		await waitFor(() =>
			expect(useAuthStore.getState().authenticated).toBe(false),
		);
		expect(waiting()).toEqual([]); // nobody's signed in

		server.reply = null;
		act(() => useAuthStore.getState().login("bob"));
		expect(waiting()).toEqual([]); // not bob's

		act(() => useAuthStore.getState().logout());
		act(() => useAuthStore.getState().login("alice"));
		expect(waiting()).toHaveLength(1);
		await goOnline();
		expect(writes().at(-1).body.steps).toBe(8500);
	});

	it("keeps changes while the server is having trouble", async () => {
		await logStepsOffline(8500);
		connect();
		server.reply = () => {
			throw httpError(503);
		};
		act(() => useNetworkStore.setState({ offline: false }));
		await waitFor(() => expect(writes()).not.toHaveLength(0));
		await act(async () => {});
		expect(waiting()).toHaveLength(1);
		server.reply = null;
	});

	it("skips a change the server turns down, says so, and uploads the rest", async () => {
		await logStepsOffline(-5, 8500);
		server.reply = (_, body) => {
			if (body.steps < 0) throw httpError(400);
		};
		await goOnline();
		expect(writes().map((r) => r.body.steps)).toEqual([-5, 8500]);
		expect(useOutboxStore.getState().rejected).toBe(1);
	});

	const failWith500 = () => {
		server.reply = () => {
			throw httpError(500);
		};
	};
	async function retry(times) {
		for (let i = 0; i < times; i++) await act(async () => syncChanges());
	}

	it("gives up on a change only the server can't handle, not during an outage", async () => {
		await logStepsOffline(8500);
		connect();
		failWith500();
		server.down = true; // loading data fails too
		await retry(10);
		expect(waiting()).toHaveLength(1);

		server.down = false;
		await retry(10);
		expect(waiting()).toEqual([]);
		expect(useOutboxStore.getState().rejected).toBe(1);
	});

	it("uploads when the app is opened again, even if the phone wrongly says it's offline", async () => {
		await logStepsOffline(8500);
		server.online = true;
		act(() => void document.dispatchEvent(new Event("visibilitychange")));
		await waitFor(() => expect(waiting()).toEqual([]));
		expect(writes().at(-1).body.steps).toBe(8500);
	});

	it("keeps changes when the username is changed", async () => {
		await logStepsOffline(8500);
		act(() => useAuthStore.getState().login("alice2"));
		expect(waiting()).toHaveLength(1);
		expect(localStorage.getItem("progresslog-outbox:alice")).toBeNull();
		await goOnline();
		expect(writes().at(-1).body.steps).toBe(8500);
	});

	it("ignores data that was loading from before the upload", async () => {
		const steps = await show("/steps");
		await logStepsOffline(8500);
		// Back online: the first try fails, so the data starts loading without it.
		connect();
		server.reply = () => {
			throw httpError(503);
		};
		let finishLoad;
		server.slowLoad = new Promise((resolve) => (finishLoad = resolve));
		await act(async () => useNetworkStore.setState({ offline: false }));
		server.slowLoad = null;
		server.reply = () => {
			server.data["/steps"] = [{ id: 100, logDate: DAY, steps: 8500 }];
		};
		await act(async () => syncChanges());
		expect(waiting()).toEqual([]);

		const seen = [];
		const { unmount } = renderHook(() => {
			seen.push(useFetch("/steps").data.length);
		});
		await act(async () => finishLoad());
		expect(seen).not.toContain(0);
		expect(steps.current.data).toMatchObject([{ steps: 8500 }]);
		unmount();
	});

	it("reloads what the server works out from the data, like PRs", async () => {
		const prs = await show("/progress/prs");
		await logStepsOffline(8500);
		// Online again, but the first try gets no answer in time.
		connect();
		server.reply = () => {
			throw Object.assign(new Error("timeout"), { code: "ECONNABORTED" });
		};
		await act(async () => useNetworkStore.setState({ offline: false }));
		expect(waiting()).toHaveLength(1);
		expect(useOutboxStore.getState().stalled).toBe(true);

		server.reply = null;
		server.data["/progress/prs"] = [{ exerciseName: "Squats" }];
		await act(async () => syncChanges());
		await waitFor(() => expect(prs.current.data).toHaveLength(1));
		expect(useOutboxStore.getState().stalled).toBe(false);
	});

	it("tries again later when only some changes got through", async () => {
		await show("/steps");
		await logStepsOffline(8500);
		await act(() => api.post("/weight", { logDate: DAY, weightLbs: 180 }));
		connect();
		server.reply = ({ url }) => {
			if (url === "/weight") throw httpError(503);
		};
		await act(async () => void syncChanges());
		expect(waiting()).toHaveLength(1);
		await waitFor(() => expect(useOutboxStore.getState().uploading).toBeNull());

		server.reply = null;
		await act(async () => void syncChanges());
		await waitFor(() => expect(waiting()).toEqual([]));
	});
});
