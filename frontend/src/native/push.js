// Push notifications for the iPhone app, through the app's own Push plugin
// (ios/App/App/PushPlugin.swift). The server sends them through Apple to the
// phones registered here.
import { registerPlugin } from "@capacitor/core";
import api from "../api";
import { isIOSApp } from "./platform";
import { readString, remove, writeString } from "../utils/storage";

const Push = registerPlugin("Push");

// The token this phone registered with, so signing out can remove it.
const TOKEN_KEY = "progresslog-push-token";

export function isPushSupported() {
	return isIOSApp();
}

/**
 * Asks iOS to allow notifications (it only asks once) and registers this
 * phone with the account. True when notifications are allowed.
 */
export async function enablePush() {
	if (!isIOSApp()) return false;
	try {
		const { token, sandbox } = await Push.register();
		await api.post("/notifications/device", { token, sandbox });
		writeString(TOKEN_KEY, token);
		return true;
	} catch {
		return false;
	}
}

/**
 * When the app opens signed in: registers again if notifications are already
 * allowed (the token can change, or someone else may have used this phone).
 * Never asks.
 */
export async function refreshPush() {
	if (!isIOSApp()) return;
	try {
		if ((await Push.permission()).status === "granted") await enablePush();
	} catch {
		// Not allowed or offline: try again next time.
	}
}

/** Signing out: this phone stops getting the account's notifications. */
export function forgetPush() {
	const token = readString(TOKEN_KEY);
	if (!isIOSApp() || !token) return Promise.resolve();
	remove(TOKEN_KEY);
	return api
		.delete(`/notifications/device/${encodeURIComponent(token)}`)
		.catch(() => {});
}

/** Calls back with where a tapped notification should open ("notifications"). */
export function onPushOpened(handler) {
	if (!isIOSApp()) return () => {};
	const listener = Push.addListener("opened", (data) => handler(data.open));
	return () => listener.then((l) => l.remove());
}
