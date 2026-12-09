import { describe, expect, it } from "vitest";
import {
	localDateStr,
	formatDate,
	formatDateShort,
	formatDayLabel,
	shortDate,
	avg,
	addDays,
} from "../utils/date";

describe("localDateStr", () => {
	it("formats a date object as YYYY-MM-DD", () => {
		expect(localDateStr(new Date(2026, 0, 5))).toBe("2026-01-05");
	});

	it("zero-pads month and day", () => {
		expect(localDateStr(new Date(2024, 8, 3))).toBe("2024-09-03");
	});

	it("handles end-of-year dates", () => {
		expect(localDateStr(new Date(2025, 11, 31))).toBe("2025-12-31");
	});
});

describe("formatDate", () => {
	it("converts YYYY-MM-DD to a short month and day", () => {
		expect(formatDate("2026-01-05")).toBe("Jan 5");
	});

	it("strips leading zeros from the day", () => {
		expect(formatDate("2026-12-09")).toBe("Dec 9");
	});

	it("returns empty string for falsy input", () => {
		expect(formatDate("")).toBe("");
		expect(formatDate(null)).toBe("");
		expect(formatDate(undefined)).toBe("");
	});
});

describe("formatDateShort", () => {
	it("converts YYYY-MM-DD to M/D/YY", () => {
		expect(formatDateShort("2026-01-05")).toBe("1/5/26");
	});

	it("uses two-digit year", () => {
		expect(formatDateShort("2000-12-31")).toBe("12/31/00");
	});
});

describe("formatDayLabel", () => {
	it('converts YYYY-MM-DD to "Dow, Mon D"', () => {
		// 2026-11-02 is a Monday
		expect(formatDayLabel("2026-11-02")).toBe("Mon, Nov 2");
	});

	it("handles the last day of the year", () => {
		// 2000-12-31 is a Sunday
		expect(formatDayLabel("2000-12-31")).toBe("Sun, Dec 31");
	});
});

describe("shortDate", () => {
	it("returns a day-of-week prefix with M/D", () => {
		// 2026-01-05 is a Monday
		expect(shortDate("2026-01-05")).toBe("Mon 1/5");
	});

	it("works for a Sunday", () => {
		// 2026-01-04 is a Sunday
		expect(shortDate("2026-01-04")).toBe("Sun 1/4");
	});

	it("works for a Saturday", () => {
		// 2026-01-03 is a Saturday
		expect(shortDate("2026-01-03")).toBe("Sat 1/3");
	});
});

describe("avg", () => {
	it("returns average of numbers as toFixed(1) string", () => {
		expect(avg([1, 2, 3])).toBe("2.0");
	});

	it("filters out null values", () => {
		expect(avg([null, 2, null, 4])).toBe("3.0");
	});

	it("returns null when all values are null", () => {
		expect(avg([null, null])).toBeNull();
	});

	it("returns null for empty array", () => {
		expect(avg([])).toBeNull();
	});

	it("rounds to one decimal place", () => {
		expect(avg([1, 2])).toBe("1.5");
		expect(avg([1, 1, 2])).toBe("1.3");
	});
});

describe("addDays", () => {
	it("moves a date back and forward across month and year ends", () => {
		expect(addDays("2026-04-10", -1)).toBe("2026-04-09");
		expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
		expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
		expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
	});

	it("isn't thrown off by daylight saving changes", () => {
		expect(addDays("2026-03-09", -1)).toBe("2026-03-08");
		expect(addDays("2026-11-02", -1)).toBe("2026-11-01");
	});
});
