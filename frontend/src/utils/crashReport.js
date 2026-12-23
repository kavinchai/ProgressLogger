// Crash reports: what broke and where, never whose phone or what they logged.
import api from "../api";
import useAuthStore from "../store/authStore";
import { readString, writeString } from "./storage";

const KEY = "crash-reports";

/** On unless turned off in Settings on this device. */
export const crashReportsOn = () => readString(KEY) !== "off";
export const setCrashReports = (on) => writeString(KEY, on ? "on" : "off");

// A page's file that didn't download (offline, or the site was just updated)
// isn't a bug; Reload fixes it.
const NOT_DOWNLOADED =
	/dynamically imported module|importing a module|preload css/i;

/** Emails a crash (the server skips ones it has seen). Never throws. */
export async function reportCrash(error, page) {
	try {
		if (!crashReportsOn() || !useAuthStore.getState().authenticated) return;
		if (NOT_DOWNLOADED.test(error?.message)) return;
		await api.post("/crashes", {
			page,
			...versions(),
			error: describe(error),
			stack: await readableStack(error?.stack),
		});
	} catch {
		// Not sent this time.
	}
}

/** `window.appInfo` comes from the iPhone app (MainViewController.swift). */
function versions() {
	const { appInfo } = window;
	if (appInfo) {
		return { appVersion: appInfo.version, device: `iOS ${appInfo.ios}` };
	}
	// The website has no version, but its built file is renamed by each update.
	const build = import.meta.url.match(/-([\w-]{8})\.js/)?.[1];
	return {
		appVersion: ["Website", build].filter(Boolean).join(" "),
		device: navigator.userAgent.slice(0, 300),
	};
}

// Error messages can quote the value that broke, which can be something the
// user logged. So only these are sent, up to where a value could start; any
// other error sends just its type, and the stack still says where it was.
const SAFE_MESSAGE =
	/^((undefined|null) is not an object \(evaluating '.*?'\)|Cannot read properties of (undefined|null)|Minified React error #\d+)/;

function describe(error) {
	const safe = String(error?.message).match(SAFE_MESSAGE)?.[0];
	return [error?.name ?? "Error", safe]
		.filter(Boolean)
		.join(": ")
		.slice(0, 500);
}

const FRAME = /[a-z]+:\/\/[^\s()@]+\/([^\s()@/]+?\.jsx?)[^\s():]*:(\d+):(\d+)/g;

/**
 * The app's own lines a crash went through, like "at History.jsx:214". The
 * built app is one squashed file, so each spot is looked up in the source map
 * beside it (vite.config.js), downloaded only now.
 */
async function readableStack(stack) {
	const frames = [...String(stack ?? "").matchAll(FRAME)].slice(0, 20);
	const { TraceMap, originalPositionFor } = await import(
		"@jridgewell/trace-mapping"
	).catch(() => ({}));
	const maps = {};
	const load = (url) =>
		(maps[url] ??= fetch(`${url}.map`)
			.then((res) => res.json())
			.then((map) => new TraceMap(map))
			.catch(() => null));

	const lines = [];
	for (const [at, file, line, column] of frames) {
		const map = await load(at.replace(/(\.jsx?).*$/, "$1"));
		if (!map) {
			lines.push(`at ${file}:${line}:${column}`);
			continue;
		}
		const { source, line: original } = originalPositionFor(map, {
			line: Number(line),
			column: Number(column) - 1,
		});
		if (source && !source.includes("node_modules"))
			lines.push(`at ${source.split("/").pop()}:${original}`);
	}
	return lines.slice(0, 10).join("\n");
}
