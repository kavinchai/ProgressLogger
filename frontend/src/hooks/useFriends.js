import useFetch, { refreshEndpoint } from "./useFetch";
import useAuthStore from "../store/authStore";

const EMPTY = {
	friends: [],
	incoming: [],
	sent: [],
	activity: [],
	blocked: [],
	badge: 0,
};

/** Reloads friends, invites and the bell count everywhere they show. */
export const refreshFriends = () => refreshEndpoint("/friends");

// The bell count refreshes each time the app comes back to the front.
let listening = false;
function refreshOnForeground() {
	if (listening || typeof document === "undefined") return;
	listening = true;
	document.addEventListener("visibilitychange", () => {
		if (
			document.visibilityState === "visible" &&
			useAuthStore.getState().authenticated
		)
			refreshFriends();
	});
}

/**
 * Friends, invites (incoming and sent), acceptances of your invites, blocked
 * people and the bell count. `loaded` is false until the first answer.
 */
export default function useFriends() {
	refreshOnForeground();
	const { data, loading } = useFetch("/friends");
	const ready = Boolean(data) && !Array.isArray(data);
	const lists = Object.fromEntries(
		Object.keys(EMPTY)
			.filter((k) => k !== "badge")
			.map((k) => [k, Array.isArray(data?.[k]) ? data[k] : []]),
	);
	return {
		...lists,
		badge: Number(data?.badge) || 0,
		loaded: ready && !loading,
	};
}
