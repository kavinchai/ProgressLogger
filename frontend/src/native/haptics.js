// Taps from the iPhone's vibration motor (Taptic Engine) so saves and deletes
// feel like a native app. Does nothing on the website.
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { isIOSApp } from "./platform";

function play(fn) {
	if (!isIOSApp()) return;
	fn().catch(() => {});
}

/** Something saved. */
export function tapSuccess() {
	play(() => Haptics.notification({ type: NotificationType.Success }));
}

/** Something deleted. */
export function tapDelete() {
	play(() => Haptics.impact({ style: ImpactStyle.Medium }));
}

/** A gesture reached its trigger point (e.g. pull to refresh). */
export function tapLight() {
	play(() => Haptics.impact({ style: ImpactStyle.Light }));
}

// Getting the motor ready is slow, so once is enough: each tick readies the next.
let ready;

/** A choice changed (segments, switches, chips), or a swipe hit the end. */
export function tapSelection() {
	play(async () => {
		try {
			await (ready ??= Haptics.selectionStart());
			await Haptics.selectionChanged();
		} catch {
			ready = null; // Try again next time.
		}
	});
}
