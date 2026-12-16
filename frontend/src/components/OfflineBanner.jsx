import { CloudUpload, TriangleAlert, WifiOff } from "lucide-react";
import useNetworkStore from "../store/networkStore";
import useAuthStore from "../store/authStore";
import useOutboxStore from "../store/outboxStore";
import { savedAt } from "../utils/offlineCache";
import { localDateStr, shortDate } from "../utils/date";
import "./OfflineBanner.css";

// "2:14 PM" for today, "Mon 11/16" for an earlier day.
function when(at) {
	const date = new Date(at);
	return localDateStr(date) === localDateStr(new Date())
		? date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
		: shortDate(localDateStr(date));
}

export default function OfflineBanner() {
	const offline = useNetworkStore((s) => s.offline);
	const username = useAuthStore((s) => s.username);
	const waiting = useOutboxStore((s) => s.changes.length > 0);
	const stalled = useOutboxStore((s) => s.stalled);
	const rejected = useOutboxStore((s) => s.rejected);

	if (rejected > 0)
		return (
			<div className="offline-banner" role="status">
				<TriangleAlert size={16} aria-hidden="true" />
				Couldn't upload {rejected} change{rejected === 1 ? "" : "s"} you made
				offline.
				<button
					type="button"
					className="btn btn-sm"
					onClick={() => useOutboxStore.setState({ rejected: 0 })}
				>
					Dismiss
				</button>
			</div>
		);
	if (!offline && !waiting) return null;

	const at = savedAt(username);
	let text = "You're offline";
	if (!offline)
		text = stalled
			? "Your changes will upload later"
			: "Uploading your changes…";
	else if (waiting) text = "Offline · your changes will upload later";
	else if (at) text = `Offline · showing data from ${when(at)}`;
	const Icon = offline ? WifiOff : CloudUpload;
	return (
		<div className="offline-banner" role="status">
			<Icon size={16} aria-hidden="true" />
			{text}
		</div>
	);
}
