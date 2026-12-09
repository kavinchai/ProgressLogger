import { useState, useEffect, useRef } from "react";

// Theme mode: "light" | "dark" | "system" (follows the OS setting).
// Every useTheme caller (app layout, Settings) stays in sync
// through a window event fired whenever the mode changes.
const THEME_EVENT = "themechange";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readMode() {
	const saved = localStorage.getItem("theme");
	return saved === "dark" || saved === "system" ? saved : "light";
}

// Switching theme cross-fades every colour quickly, like iOS (CSS in
// global.css). The first time a page applies the theme it just sets it.
const FADE_MS = 250;
let fadeTimer;
function applyTheme(dark, fade) {
	const root = document.documentElement;
	if (root.classList.contains("dark") === dark) return;
	const reduce = window.matchMedia?.(
		"(prefers-reduced-motion: reduce)",
	).matches;
	if (fade && !reduce) {
		root.classList.add("theme-fade");
		clearTimeout(fadeTimer);
		fadeTimer = setTimeout(() => root.classList.remove("theme-fade"), FADE_MS);
	}
	root.classList.toggle("dark", dark);
}

// The page colour as theme-color: Safari tints its bars with it, and the
// iPhone app paints the area revealed by overscrolling with it
// (MainViewController.swift), so no white ever shows past the page.
function shareBackground() {
	const bg = getComputedStyle(document.documentElement)
		.getPropertyValue("--bg")
		.trim();
	if (!bg) return;
	let meta = document.querySelector('meta[name="theme-color"]');
	if (!meta) {
		meta = document.createElement("meta");
		meta.name = "theme-color";
		document.head.appendChild(meta);
	}
	meta.content = bg;
}

const systemPrefersDark = () =>
	window.matchMedia?.(DARK_QUERY).matches ?? false;

export default function useTheme() {
	const [mode, setModeState] = useState(readMode);
	const [systemDark, setSystemDark] = useState(systemPrefersDark);
	const dark = mode === "dark" || (mode === "system" && systemDark);

	const applied = useRef(false);
	useEffect(() => {
		applyTheme(dark, applied.current);
		shareBackground();
		applied.current = true;
	}, [dark]);

	useEffect(() => {
		const sync = () => setModeState(readMode());
		window.addEventListener(THEME_EVENT, sync);
		return () => window.removeEventListener(THEME_EVENT, sync);
	}, []);

	useEffect(() => {
		if (mode !== "system") return;
		const mql = window.matchMedia?.(DARK_QUERY);
		if (!mql) return;
		setSystemDark(mql.matches);
		const onChange = (e) => setSystemDark(e.matches);
		mql.addEventListener("change", onChange);
		return () => mql.removeEventListener("change", onChange);
	}, [mode]);

	function setMode(next) {
		localStorage.setItem("theme", next);
		setModeState(next);
		window.dispatchEvent(new Event(THEME_EVENT));
	}

	// Light/dark toggle used by the sidebar and phone top bar.
	function setDark(value) {
		const next = typeof value === "function" ? value(dark) : value;
		setMode(next ? "dark" : "light");
	}

	return [dark, setDark, mode, setMode];
}
