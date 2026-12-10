import useFetch, { refreshEndpoint } from "./useFetch";

/** Reloads friends, invites and the bell count everywhere they show. */
export const refreshFriends = () => refreshEndpoint("/friends");

/**
 * Friends, invites (incoming and sent), acceptances of your invites, blocked
 * people and the bell count. `loaded` is false until the first answer. The
 * app layout refreshes it each time the app comes back to the front.
 */
export default function useFriends() {
	const { data, loading } = useFetch("/friends");
	// Before the first answer useFetch gives [], not the object.
	const ready = Boolean(data) && !Array.isArray(data);
	const {
		friends = [],
		incoming = [],
		sent = [],
		activity = [],
		blocked = [],
		badge = 0,
	} = ready ? data : {};
	return {
		friends,
		incoming,
		sent,
		activity,
		blocked,
		badge: Number(badge) || 0,
		loaded: ready && !loading,
	};
}
