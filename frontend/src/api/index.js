import axios from "axios";
import useAuthStore from "../store/authStore";
import useNetworkStore from "../store/networkStore";
import { isNetworkError } from "../utils/errors";
import offlineAdapter from "./offline";

const api = axios.create({
	baseURL: import.meta.env.VITE_API_URL ?? "/api",
	headers: { "Content-Type": "application/json" },
	withCredentials: true,
	adapter: offlineAdapter,
});

// Any answer from the server means we're online.
export function trackResponse(response) {
	if (!response.savedOffline) useNetworkStore.setState({ offline: false });
	return response;
}

// No answer means offline; a 401 logs out.
export function trackError(error) {
	if (isNetworkError(error)) {
		useNetworkStore.setState({ offline: true });
	} else if (error.response) {
		useNetworkStore.setState({ offline: false });
		if (error.response.status === 401) {
			useAuthStore.getState().logout();
		}
	}
	return Promise.reject(error);
}

api.interceptors.response.use(trackResponse, trackError);

export default api;
