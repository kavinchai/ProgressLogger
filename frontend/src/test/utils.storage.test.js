import { afterEach, describe, expect, it, vi } from "vitest";
import {
	readJSON,
	readString,
	remove,
	writeJSON,
	writeString,
} from "../utils/storage";

afterEach(() => {
	vi.restoreAllMocks();
	localStorage.clear();
});

describe("storage", () => {
	it("round-trips JSON and strings", () => {
		writeJSON("a", [1, 2]);
		writeString("b", "week");
		expect(readJSON("a", [])).toEqual([1, 2]);
		expect(readString("b")).toBe("week");
		remove("b");
		expect(readString("b")).toBeNull();
	});

	it("falls back when nothing is saved or the saved value is broken", () => {
		expect(readJSON("missing", ["x"])).toEqual(["x"]);
		localStorage.setItem("bad", "{not json");
		expect(readJSON("bad", "fallback")).toBe("fallback");
	});

	it("never throws when storage is blocked (private mode)", () => {
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		expect(readJSON("a", 1)).toBe(1);
		expect(readString("a")).toBeNull();
		expect(() => writeJSON("a", 1)).not.toThrow();
		expect(() => writeString("a", "1")).not.toThrow();
	});
});
