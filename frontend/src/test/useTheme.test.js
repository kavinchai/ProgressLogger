import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import useTheme from "../hooks/useTheme";

beforeEach(() => {
	localStorage.clear();
	document.documentElement.classList.remove("dark");
});

afterEach(() => {
	localStorage.clear();
	document.documentElement.classList.remove("dark");
});

describe("useTheme", () => {
	it("defaults to light mode when localStorage has no theme", () => {
		const { result } = renderHook(() => useTheme());
		expect(result.current.dark).toBe(false);
	});

	it('starts in dark mode when localStorage has "dark"', () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderHook(() => useTheme());
		expect(result.current.dark).toBe(true);
	});

	it('starts in light mode when localStorage has "light"', () => {
		localStorage.setItem("theme", "light");
		const { result } = renderHook(() => useTheme());
		expect(result.current.dark).toBe(false);
	});

	it('toggling to dark adds "dark" class to documentElement', () => {
		const { result } = renderHook(() => useTheme());
		act(() => result.current.setMode("dark"));
		expect(document.documentElement.classList.contains("dark")).toBe(true);
	});

	it('toggling to light removes "dark" class from documentElement', () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderHook(() => useTheme());
		act(() => result.current.setMode("light"));
		expect(document.documentElement.classList.contains("dark")).toBe(false);
	});

	it("persists dark preference to localStorage", () => {
		const { result } = renderHook(() => useTheme());
		act(() => result.current.setMode("dark"));
		expect(localStorage.getItem("theme")).toBe("dark");
	});

	it("persists light preference to localStorage", () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderHook(() => useTheme());
		act(() => result.current.setMode("light"));
		expect(localStorage.getItem("theme")).toBe("light");
	});

	it('"system" follows the OS dark-mode setting', () => {
		window.matchMedia = vi.fn().mockReturnValue({
			matches: true,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		});
		localStorage.setItem("theme", "system");
		const { result } = renderHook(() => useTheme());
		expect(result.current.dark).toBe(true);
		expect(result.current.mode).toBe("system");
		expect(document.documentElement.classList.contains("dark")).toBe(true);
		delete window.matchMedia;
	});

	it("setMode saves the mode", () => {
		const { result } = renderHook(() => useTheme());
		act(() => result.current.setMode("system"));
		expect(localStorage.getItem("theme")).toBe("system");
		expect(result.current.mode).toBe("system");
	});

	it("keeps every caller in sync when one changes the mode", () => {
		const a = renderHook(() => useTheme());
		const b = renderHook(() => useTheme());
		act(() => a.result.current.setMode("dark"));
		expect(b.result.current.dark).toBe(true);
		expect(b.result.current.mode).toBe("dark");
	});

	describe("switching fades", () => {
		afterEach(() => {
			vi.useRealTimers();
			document.documentElement.classList.remove("theme-fade");
		});

		it("cross-fades the colours for a moment when the theme changes", () => {
			vi.useFakeTimers();
			const { result } = renderHook(() => useTheme());
			act(() => result.current.setMode("dark"));
			const root = document.documentElement;
			expect(root.classList.contains("theme-fade")).toBe(true);
			act(() => vi.advanceTimersByTime(300));
			expect(root.classList.contains("theme-fade")).toBe(false);
			expect(root.classList.contains("dark")).toBe(true);
		});

		it("doesn't fade when the app opens in dark mode", () => {
			localStorage.setItem("theme", "dark");
			renderHook(() => useTheme());
			expect(document.documentElement.classList.contains("theme-fade")).toBe(
				false,
			);
		});

		it("switches at once with Reduce Motion on", () => {
			window.matchMedia = (q) => ({
				matches: q.includes("reduce"),
				addEventListener() {},
				removeEventListener() {},
			});
			const { result } = renderHook(() => useTheme());
			act(() => result.current.setMode("dark"));
			expect(document.documentElement.classList.contains("theme-fade")).toBe(
				false,
			);
			delete window.matchMedia;
		});
	});

	it("tells the browser (and the iPhone app's overscroll) the page colour", () => {
		const root = document.documentElement;
		root.style.setProperty("--bg", "#f2f2f7");
		const { result } = renderHook(() => useTheme());
		const meta = () => document.querySelector('meta[name="theme-color"]');
		expect(meta()).toHaveAttribute("content", "#f2f2f7");
		root.style.setProperty("--bg", "#0f1014");
		act(() => result.current.setMode("dark"));
		expect(meta()).toHaveAttribute("content", "#0f1014");
		root.style.removeProperty("--bg");
		meta().remove();
	});
});
