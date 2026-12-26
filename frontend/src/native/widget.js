// Feeds the iOS home-screen widget (ios/App/ProgressWidget). The app saves
// today's totals to storage shared with the widget, through the app's own
// WidgetBridge plugin (ios/App/App/WidgetBridgePlugin.swift), and iOS redraws it.
// The plugin also reports taps on a widget.
import { registerPlugin } from "@capacitor/core";
import useAuthStore from "../store/authStore";
import useWidgetTapStore from "../store/widgetTapStore";
import { isIOSApp } from "./platform";

const WidgetBridge = registerPlugin("WidgetBridge");

let lastSent = null;

/** Sends today's totals to the widget, skipping repeats of what it already shows. */
export function updateWidget(totals) {
	if (!isIOSApp()) return;
	const key = JSON.stringify(totals);
	if (key === lastSent) return;
	lastSent = key;
	WidgetBridge.update(totals).catch(() => {
		lastSent = null;
	});
}

/** Calls back with the sheet a tapped widget should open, "meal" or "steps". */
export function onWidgetOpened(handler) {
	if (!isIOSApp()) return () => {};
	const listener = WidgetBridge.addListener("opened", (data) =>
		handler(data.open),
	);
	return () => listener.then((l) => l.remove());
}

// Blank the widget on logout or a change of account so it never shows the
// previous person's day, and forget a tap that hasn't opened its sheet yet.
useAuthStore.subscribe((state, prev) => {
	if (!state.authenticated || state.username !== prev.username) {
		lastSent = null;
		useWidgetTapStore.setState({ sheet: null });
		if (isIOSApp()) WidgetBridge.clear().catch(() => {});
	}
});
