import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import useAuthStore from "../store/authStore";
import { reportCrash, setCrashReports } from "../utils/crashReport";

vi.mock("../api", () => ({ default: { post: vi.fn() } }));

/** An error thrown at line 1, column 5 of the built app. */
function crash(message = "undefined is not an object (evaluating 'e.sets')") {
	const error = new TypeError(message);
	error.stack = "Fn@capacitor://localhost/assets/index-abc.js:1:5";
	return error;
}
const sent = () => api.post.mock.calls[0]?.[1];

describe("reportCrash", () => {
	beforeEach(() => {
		localStorage.clear();
		api.post.mockReset().mockResolvedValue({});
		useAuthStore.setState({ authenticated: true, username: "alice" });
		window.appInfo = { version: "1.0.5 (66)", ios: "26.1" };
		vi.stubGlobal(
			"fetch",
			vi.fn(() =>
				Promise.resolve({
					json: () =>
						Promise.resolve({
							version: 3,
							sources: ["../../src/pages/History.jsx"],
							names: [],
							mappings: "AAgBA", // line 17
						}),
				}),
			),
		);
	});
	afterEach(() => {
		delete window.appInfo;
		vi.unstubAllGlobals();
	});

	it("sends the error, page, versions and the line it came from, and nothing else", async () => {
		await reportCrash(crash(), "History");
		expect(api.post).toHaveBeenCalledWith("/crashes", {
			page: "History",
			appVersion: "1.0.5 (66)",
			device: "iOS 26.1",
			error: "TypeError: undefined is not an object (evaluating 'e.sets')",
			stack: "at History.jsx:17",
		});
	});

	it("still sends when the line can't be looked up", async () => {
		fetch.mockRejectedValue(new Error("offline"));
		await reportCrash(crash(), "History");
		expect(sent().stack).toBe("at index-abc.js:1:5");
	});

	it.each([
		// Safari, then Chrome, quoting what was logged.
		["t is not a function. (In 't()', 't' is \"My Knee Rehab\")", "TypeError"],
		[
			"Cannot use 'in' operator to search for 'a' in My Knee Rehab",
			"TypeError",
		],
		[
			"Cannot read properties of undefined (reading 'My Knee Rehab')",
			"TypeError: Cannot read properties of undefined",
		],
		[
			"undefined is not an object (evaluating 'e.sets')",
			"TypeError: undefined is not an object (evaluating 'e.sets')",
		],
	])("never sends what was logged: %s", async (message, error) => {
		await reportCrash(crash(message), "Today");
		expect(sent().error).toBe(error);
	});

	it("leaves out libraries' lines, and files it can't look up keep their place", async () => {
		const error = crash();
		error.stack = [
			"a@capacitor://localhost/assets/index-abc.js:1:5",
			"b@capacitor://localhost/assets/index-abc.js:2:5",
			"c@capacitor://localhost/assets/other-abc.js:3:7",
		].join("\n");
		fetch.mockImplementation((url) =>
			url.includes("other")
				? Promise.reject(new Error("offline"))
				: Promise.resolve({
						json: () =>
							Promise.resolve({
								version: 3,
								sources: ["../src/pages/History.jsx", "../node_modules/x.js"],
								names: [],
								mappings: "AAgBA;ACAA",
							}),
					}),
		);
		await reportCrash(error, "History");
		expect(sent().stack).toBe("at History.jsx:17\nat other-abc.js:3:7");
	});

	it("sends nothing when turned off, signed out, or a page's file just didn't download", async () => {
		setCrashReports(false);
		await reportCrash(crash(), "History");
		setCrashReports(true);
		await reportCrash(crash("Importing a module script failed."), "Progress");
		useAuthStore.setState({ authenticated: false });
		await reportCrash(crash(), "Login");
		expect(api.post).not.toHaveBeenCalled();
	});

	it("never throws, whatever was thrown or if sending fails", async () => {
		api.post.mockRejectedValue(new Error("offline"));
		await expect(reportCrash(undefined, "Today")).resolves.toBeUndefined();
	});
});
