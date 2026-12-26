import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import useFetch, { prefetchAll, refreshAll } from "../hooks/useFetch";
import useAuthStore from "../store/authStore";
import useNetworkStore from "../store/networkStore";

vi.mock("../api", () => ({
	default: { get: vi.fn() },
}));

import api from "../api";

beforeEach(() => {
	vi.clearAllMocks();
});

describe("useFetch", () => {
	it("starts in loading state with empty data", () => {
		api.get.mockResolvedValue({ data: [] });
		const { result } = renderHook(() => useFetch("/test"));
		expect(result.current.loading).toBe(true);
		expect(result.current.data).toEqual([]);
		expect(result.current.error).toBeNull();
	});

	it("sets data and clears loading on success", async () => {
		const payload = [{ id: 1 }, { id: 2 }];
		api.get.mockResolvedValue({ data: payload });

		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.loading).toBe(false));

		expect(result.current.data).toEqual(payload);
		expect(result.current.error).toBeNull();
	});

	it("sets error and clears loading on failure", async () => {
		api.get.mockRejectedValue(new Error("Server error"));

		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.loading).toBe(false));

		expect(result.current.error).toBe("Server error");
		expect(result.current.data).toEqual([]);
	});

	it("uses fallback error message when error has no message", async () => {
		api.get.mockRejectedValue({});

		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.loading).toBe(false));

		expect(result.current.error).toBe("Failed to load data");
	});

	it("calls the correct endpoint", async () => {
		api.get.mockResolvedValue({ data: [] });

		renderHook(() => useFetch("/workouts"));
		await waitFor(() => expect(api.get).toHaveBeenCalledWith("/workouts"));
	});

	it("keeps loading false during a refetch so open UI is not unmounted", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.loading).toBe(false));

		// Make the next fetch hang so we can observe state mid-refetch.
		let resolve;
		api.get.mockReturnValue(
			new Promise((r) => {
				resolve = r;
			}),
		);
		act(() => {
			result.current.refetch();
		});

		// While the refetch is in flight, loading must stay false (stale data shown).
		expect(result.current.loading).toBe(false);

		await act(async () => {
			resolve({ data: [{ id: 1 }, { id: 2 }] });
		});
		expect(result.current.data).toHaveLength(2);
	});

	it("refetch triggers a second API call", async () => {
		api.get.mockResolvedValue({ data: [] });

		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.loading).toBe(false));

		result.current.refetch();
		await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
	});

	it("re-fetches when endpoint changes", async () => {
		api.get.mockResolvedValue({ data: [] });

		const { rerender } = renderHook(({ ep }) => useFetch(ep), {
			initialProps: { ep: "/workouts" },
		});
		await waitFor(() => expect(api.get).toHaveBeenCalledWith("/workouts"));

		rerender({ ep: "/nutrition" });
		await waitFor(() => expect(api.get).toHaveBeenCalledWith("/nutrition"));
	});
});

describe("useFetch — shared cache", () => {
	it("a second user of the same endpoint gets cached data instantly, then revalidates", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const first = renderHook(() => useFetch("/cached"));
		await waitFor(() => expect(first.result.current.loading).toBe(false));
		first.unmount();

		api.get.mockResolvedValue({ data: [{ id: 1 }, { id: 2 }] });
		const second = renderHook(() => useFetch("/cached"));
		// Cached value is shown immediately, without a loading state
		expect(second.result.current.loading).toBe(false);
		expect(second.result.current.data).toEqual([{ id: 1 }]);
		// ...and is refreshed in the background
		await waitFor(() => expect(second.result.current.data).toHaveLength(2));
		expect(api.get).toHaveBeenCalledTimes(2);
	});

	it("components mounting together share one request", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const a = renderHook(() => useFetch("/shared"));
		const b = renderHook(() => useFetch("/shared"));
		await waitFor(() => expect(b.result.current.loading).toBe(false));
		expect(a.result.current.data).toEqual([{ id: 1 }]);
		expect(api.get).toHaveBeenCalledTimes(1);
	});

	it("refetch in one component updates every component on that endpoint", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const a = renderHook(() => useFetch("/sync"));
		const b = renderHook(() => useFetch("/sync"));
		await waitFor(() => expect(b.result.current.loading).toBe(false));

		api.get.mockResolvedValue({ data: [{ id: 1 }, { id: 9 }] });
		await act(async () => {
			a.result.current.refetch();
		});
		await waitFor(() => expect(b.result.current.data).toHaveLength(2));
	});

	it("keeps showing cached data when a background refresh fails", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const first = renderHook(() => useFetch("/flaky"));
		await waitFor(() => expect(first.result.current.loading).toBe(false));
		first.unmount();

		api.get.mockRejectedValue(new Error("offline"));
		const second = renderHook(() => useFetch("/flaky"));
		await waitFor(() => expect(second.result.current.error).toBe("offline"));
		expect(second.result.current.data).toEqual([{ id: 1 }]);
	});

	it("logging out clears the cache", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const first = renderHook(() => useFetch("/private"));
		await waitFor(() => expect(first.result.current.loading).toBe(false));
		first.unmount();

		act(() => {
			useAuthStore.getState().login("kavin");
			useAuthStore.getState().logout();
		});

		api.get.mockReturnValue(new Promise(() => {}));
		const second = renderHook(() => useFetch("/private"));
		expect(second.result.current.loading).toBe(true);
		expect(second.result.current.data).toEqual([]);
	});

	it("switching to a different user clears the cache", async () => {
		act(() => useAuthStore.getState().login("alice"));
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const first = renderHook(() => useFetch("/mine"));
		await waitFor(() => expect(first.result.current.loading).toBe(false));
		first.unmount();

		act(() => useAuthStore.getState().login("bob"));
		api.get.mockReturnValue(new Promise(() => {}));
		const second = renderHook(() => useFetch("/mine"));
		expect(second.result.current.data).toEqual([]);
		act(() => useAuthStore.getState().logout());
	});
});

describe("useFetch — what refetch waits for", () => {
	const loaded = async () => {
		api.get.mockResolvedValue({ data: ["old"] });
		const { result } = renderHook(() => useFetch("/test"));
		await waitFor(() => expect(result.current.data).toEqual(["old"]));
		return result;
	};

	it("finishes only once a newer load that replaced it has", async () => {
		const result = await loaded();
		const answers = [];
		api.get.mockImplementation(
			() => new Promise((resolve) => answers.push(resolve)),
		);
		let finished = false;
		await act(async () => {
			result.current.refetch().then(() => (finished = true));
			refreshAll(); // the connection came back
			answers[0]({ data: ["replaced"] });
		});
		expect(finished).toBe(false);

		await act(async () => answers[1]({ data: ["new"] }));
		expect(finished).toBe(true);
		expect(result.current.data).toEqual(["new"]);
	});

	it("says whether the data is the latest or only what was saved", async () => {
		const result = await loaded();
		await act(async () => expect(await result.current.refetch()).toBe(true));

		api.get.mockRejectedValue({ response: { status: 503 } });
		await act(async () => expect(await result.current.refetch()).toBe(false));
	});
});

describe("useFetch — refreshAll", () => {
	it("reloads every endpoint on screen and updates it", async () => {
		api.get.mockImplementation((url) => Promise.resolve({ data: [url, 1] }));
		const a = renderHook(() => useFetch("/all-a"));
		const b = renderHook(() => useFetch("/all-b"));
		await waitFor(() => expect(b.result.current.loading).toBe(false));

		api.get.mockClear();
		api.get.mockImplementation((url) => Promise.resolve({ data: [url, 2] }));
		await act(() => refreshAll());

		expect(api.get).toHaveBeenCalledWith("/all-a");
		expect(api.get).toHaveBeenCalledWith("/all-b");
		expect(a.result.current.data).toEqual(["/all-a", 2]);
		expect(b.result.current.data).toEqual(["/all-b", 2]);
	});

	it("skips endpoints no screen is showing any more", async () => {
		api.get.mockResolvedValue({ data: [] });
		const gone = renderHook(() => useFetch("/all-gone"));
		await waitFor(() => expect(gone.result.current.loading).toBe(false));
		gone.unmount();

		api.get.mockClear();
		await act(() => refreshAll());

		expect(api.get).not.toHaveBeenCalledWith("/all-gone");
	});
});

describe("useFetch — offline", () => {
	const NETWORK_ERROR = Object.assign(new Error("Network Error"), {
		code: "ERR_NETWORK",
	});
	const savedKey = (user, endpoint) => `progresslog-cache:${user}:${endpoint}`;

	beforeEach(() => {
		act(() => useAuthStore.getState().login("alice"));
	});

	it("saves what it loads on the phone, per user", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const { result } = renderHook(() => useFetch("/weight"));
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(
			JSON.parse(localStorage.getItem(savedKey("alice", "/weight"))),
		).toEqual([{ id: 1 }]);
	});

	it("opens straight from saved data and shows no error when the server can't be reached", async () => {
		localStorage.setItem(
			savedKey("alice", "/weight"),
			JSON.stringify([{ id: 7 }]),
		);
		api.get.mockRejectedValue(NETWORK_ERROR);
		const { result } = renderHook(() => useFetch("/weight"));
		expect(result.current.loading).toBe(false);
		expect(result.current.data).toEqual([{ id: 7 }]);
		await waitFor(() => expect(api.get).toHaveBeenCalled());
		await act(async () => {});
		expect(result.current.error).toBeNull();
		expect(result.current.data).toEqual([{ id: 7 }]);
	});

	it("still shows the error when offline with nothing saved", async () => {
		api.get.mockRejectedValue(NETWORK_ERROR);
		const { result } = renderHook(() => useFetch("/weight"));
		await waitFor(() => expect(result.current.error).toBe("Network Error"));
		expect(result.current.data).toEqual([]);
	});

	it("doesn't show another user's saved data", () => {
		localStorage.setItem(
			savedKey("bob", "/weight"),
			JSON.stringify([{ id: 7 }]),
		);
		api.get.mockReturnValue(new Promise(() => {}));
		const { result } = renderHook(() => useFetch("/weight"));
		expect(result.current.loading).toBe(true);
		expect(result.current.data).toEqual([]);
	});

	it("logging out deletes the saved data", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const { result } = renderHook(() => useFetch("/weight"));
		await waitFor(() => expect(result.current.loading).toBe(false));
		act(() => useAuthStore.getState().logout());
		expect(localStorage.getItem(savedKey("alice", "/weight"))).toBeNull();
	});

	it("reloads what's on screen when the connection comes back", async () => {
		api.get.mockResolvedValue({ data: [{ id: 1 }] });
		const { result } = renderHook(() => useFetch("/weight"));
		await waitFor(() => expect(result.current.loading).toBe(false));
		act(() => useNetworkStore.setState({ offline: true }));
		api.get.mockClear();
		api.get.mockResolvedValue({ data: [{ id: 2 }] });
		act(() => useNetworkStore.setState({ offline: false }));
		await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));
		expect(api.get).toHaveBeenCalledWith("/weight");
	});
});

describe("prefetchAll — everything saved for offline at sign-in", () => {
	const NETWORK_ERROR = Object.assign(new Error("Network Error"), {
		code: "ERR_NETWORK",
	});
	const ENDPOINTS = [
		"/workouts",
		"/nutrition",
		"/weight",
		"/steps",
		"/progress/prs",
		"/progress/strength",
		"/profile/goals",
	];
	const saved = (name) =>
		JSON.parse(localStorage.getItem(`progresslog-cache:alice:${name}`));

	beforeEach(() => {
		act(() => useAuthStore.getState().login("alice"));
		api.get.mockImplementation((url) => Promise.resolve({ data: { url } }));
	});

	it("downloads every screen's data and saves it on the phone", async () => {
		await prefetchAll();
		for (const endpoint of ENDPOINTS) {
			expect(api.get).toHaveBeenCalledWith(endpoint);
		}
		expect(saved("/workouts")).toEqual({ url: "/workouts" });
		expect(saved("/progress/strength")).toEqual({ url: "/progress/strength" });
		expect(saved("/profile/goals")).toEqual({ url: "/profile/goals" });
	});

	it("lets a screen never opened before show its data offline", async () => {
		await prefetchAll();
		api.get.mockRejectedValue(NETWORK_ERROR);
		const { result } = renderHook(() => useFetch("/progress/prs"));
		expect(result.current.loading).toBe(false);
		expect(result.current.data).toEqual({ url: "/progress/prs" });
		await act(async () => {});
		expect(result.current.error).toBeNull();
	});

	it("reports each piece as it's saved", async () => {
		const onProgress = vi.fn();
		await prefetchAll(onProgress);
		expect(onProgress).toHaveBeenCalledTimes(ENDPOINTS.length);
		for (const endpoint of ENDPOINTS) {
			expect(onProgress).toHaveBeenCalledWith(endpoint);
		}
	});

	it("still finishes when offline", async () => {
		api.get.mockRejectedValue(NETWORK_ERROR);
		await expect(prefetchAll()).resolves.toBeDefined();
	});
});
