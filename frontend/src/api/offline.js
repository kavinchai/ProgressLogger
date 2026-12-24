// Sits between the app and the network. A day's logging (weight, steps, meals,
// workouts) that can't reach the server waits in the outbox instead of failing,
// and answers as if it had been saved, so no screen has to know.
import axios from "axios";
import useNetworkStore from "../store/networkStore";
import useOutboxStore, {
	addChange,
	newTempId,
	removeChange,
	withRealIds,
} from "../store/outboxStore";
import { isUnavailable } from "../utils/errors";
import { dataFor } from "../utils/pendingChanges";

// On a weak signal, stop waiting and save it on the phone.
const SAVE_TIMEOUT_MS = 5000;
// Any other save: what iOS allows by default. A big import can take longer.
const DEFAULT_TIMEOUT_MS = 60000;
const unlimited = ({ method, url }) => method === "get" || url === "/import";

const UNREACHABLE = ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"];

/**
 * Sends it, with a time limit of its own: the iPhone app's requests go through
 * Capacitor, which ignores the one axios sets and waits 10 minutes.
 */
async function sendToServer(config) {
	const request = axios.getAdapter(axios.defaults.adapter, config)(config);
	const limit = config.timeout || (unlimited(config) ? 0 : DEFAULT_TIMEOUT_MS);
	if (!limit) return request;
	let timer;
	const tooLong = new Promise((_, reject) => {
		timer = setTimeout(
			() =>
				reject(
					new axios.AxiosError(
						`timeout of ${limit}ms exceeded`,
						"ECONNABORTED",
						config,
					),
				),
			limit,
		);
	});
	return Promise.race([request, tooLong]).finally(() => clearTimeout(timer));
}

const answer = (config, data) => ({
	status: 202,
	statusText: "Saved offline",
	headers: {},
	config,
	data,
	savedOffline: true,
});

const waiting = () => useOutboxStore.getState().changes;

// A workout or meal the server would add again if it got it twice.
const addsNew = (method, url) =>
	method === "post" && /^\/workouts$|\/meals$/.test(url);

// 32 random hex digits (crypto.randomUUID needs iOS 15.4).
const newChangeId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
		b.toString(16).padStart(2, "0"),
	).join("");

/** What the server's answer would hold that callers use: ids of what's new. */
function savedData(change) {
	const id = change.tempId;
	return change.url.endsWith("/meals")
		? { meals: [{ ...change.body, id }] }
		: { id };
}

const networkError = (config) =>
	new axios.AxiosError("Network Error", "ERR_NETWORK", config);

// The latest delete, if it's waiting on the phone: its change id, else null.
let queuedDelete = null;

/**
 * Undo takes back the latest delete. One that never left the phone is just
 * dropped (true); one the server has is the server's to undo (false). When it
 * may have got there, only the server can tell, so Undo needs a connection.
 */
async function undoQueuedDelete(config) {
	await useOutboxStore.getState().uploading;
	const change = waiting().find((c) => c.id === queuedDelete);
	if (!change) return false;
	if (change.sent) throw networkError(config);
	removeChange(change.id);
	return true;
}

export default async function offlineAdapter(config) {
	if (config.uploading) return sendToServer(config);

	const url = withRealIds(config.url);
	const method = config.method;
	if (method === "post" && url === "/undo" && (await undoQueuedDelete(config)))
		return answer(config, {});
	if (method === "delete") queuedDelete = null;
	if (!dataFor(method, url)) return sendToServer({ ...config, url });

	const body = config.data ? JSON.parse(config.data) : undefined;
	const change = {
		id: newChangeId(),
		tempId: newTempId(),
		method,
		url,
		params: config.params,
		body,
	};
	if (addsNew(method, url)) body.clientId = change.id;

	// Anything already waiting goes first, so later changes join the queue.
	if (!useNetworkStore.getState().offline && waiting().length === 0) {
		const connected = navigator.onLine !== false;
		try {
			return await sendToServer({
				...config,
				url,
				data: body && JSON.stringify(body),
				timeout: SAVE_TIMEOUT_MS,
			});
		} catch (ex) {
			const unavailable = isUnavailable(ex);
			if (!unavailable && !UNREACHABLE.includes(ex.code)) throw ex;
			// No answer, but the server may have got it.
			change.sent = connected && !unavailable;
			// The phone itself is online when the server says it's unavailable.
			if (!unavailable) useNetworkStore.setState({ offline: true });
		}
	}

	try {
		addChange(change);
	} catch {
		// No room on the phone: the save fails like any other offline.
		throw networkError(config);
	}
	if (method === "delete") queuedDelete = change.id;
	return answer(config, savedData(change));
}
