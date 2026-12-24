import useNetworkStore from "../store/networkStore";

const OFFLINE_SAVE = "You're offline. Connect to save this.";
export const OFFLINE_LOAD = "You're offline. Connect to load this.";

export const isNetworkError = (ex) => ex?.code === "ERR_NETWORK";

/** The server answered that it can't do anything for now: its database is down. */
export const isUnavailable = (ex) => ex?.response?.status === 503;

/** What to show when a save fails: offline, the server's message, or the fallback. */
export function errorMessage(ex, fallback, offline = OFFLINE_SAVE) {
	if (isNetworkError(ex) || useNetworkStore.getState().offline) return offline;
	return ex?.response?.data?.message ?? fallback;
}
