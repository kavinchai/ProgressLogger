import { describe, expect, it } from "vitest";
import { monthDay, monthYear, shortAgo } from "../utils/friends";

describe("shortAgo", () => {
	const now = new Date("2026-12-08T12:00:00Z").getTime();
	const before = (ms) => new Date(now - ms).toISOString();
	const MIN = 60000;

	it("counts minutes, hours, days, then weeks", () => {
		expect(shortAgo(before(20 * 1000), now)).toBe("just now");
		expect(shortAgo(before(5 * MIN), now)).toBe("5m");
		expect(shortAgo(before(2 * 60 * MIN), now)).toBe("2h");
		expect(shortAgo(before(26 * 60 * MIN), now)).toBe("1d");
		expect(shortAgo(before(15 * 24 * 60 * MIN), now)).toBe("2w");
	});
});

describe("monthYear and monthDay", () => {
	it("formats a sign-up date and a friends-since date", () => {
		expect(monthYear("2026-03-14")).toBe("March 2026");
		expect(monthDay("2026-12-04T15:00:00")).toBe("Dec 4");
	});
});
