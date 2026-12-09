import { useState } from "react";
import api from "../../api";
import Modal from "../Modal";
import Avatar from "../Avatar";
import { ListGroup, ListRow } from "../ios/Ios";
import { useToast } from "../Toast";
import useDeleteWithUndo from "../../hooks/useDeleteWithUndo";
import { refreshFriends } from "../../hooks/useFriends";
import { errorMessage } from "../../utils/errors";
import { monthDay } from "../../utils/friends";

const REASONS = [
	"Offensive username",
	"Spam or unwanted invites",
	"Harassment",
	"Something else",
];

const OFFLINE = "You're offline. Connect to do this.";

/** Report someone: pick a reason, Send. Reporting also blocks them. */
function ReportSheet({ username, onDone, onClose }) {
	const toast = useToast();
	const [reason, setReason] = useState(REASONS[0]);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);

	async function send(e) {
		e.preventDefault();
		setSaving(true);
		setError(null);
		try {
			await api.post("/friends/reports", { username, reason });
			toast.show({
				variant: "undo",
				message: `Thanks. ${username} is reported and blocked.`,
				durationMs: 4000,
			});
			refreshFriends();
			onDone();
		} catch (err) {
			setError(
				errorMessage(err, "Couldn't send the report. Try again.", OFFLINE),
			);
			setSaving(false);
		}
	}

	return (
		<Modal
			title={`Report ${username}`}
			onClose={onClose}
			form={{
				id: "report-form",
				saving,
				saveLabel: "Send",
				savingLabel: "Sending…",
			}}
		>
			<form id="report-form" onSubmit={send}>
				<fieldset className="sheet-group fr-reasons">
					<legend className="fr-legend">Why are you reporting them?</legend>
					{REASONS.map((r) => (
						<label key={r} className="sheet-field fr-reason">
							<input
								type="radio"
								name="reason"
								value={r}
								checked={reason === r}
								onChange={() => setReason(r)}
							/>
							{r}
						</label>
					))}
				</fieldset>
			</form>
			{error && (
				<p className="fr-error" role="alert">
					{error}
				</p>
			)}
			<p className="fr-hint">Reporting also blocks {username}.</p>
		</Modal>
	);
}

/** A friend's sheet: Remove (with Undo), Block and Report. They aren't told. */
export default function FriendSheet({ friend, onClose }) {
	const toast = useToast();
	const deleteWithUndo = useDeleteWithUndo();
	const [reporting, setReporting] = useState(false);
	const { username } = friend;

	if (reporting)
		return (
			<ReportSheet
				username={username}
				onDone={onClose}
				onClose={() => setReporting(false)}
			/>
		);

	async function remove() {
		const removed = await deleteWithUndo({
			remove: () => api.delete(`/friends/${encodeURIComponent(username)}`),
			message: `Removed ${username}`,
			refresh: refreshFriends,
		});
		if (removed) onClose();
	}

	async function block() {
		try {
			await api.post("/friends/blocks", { username });
			toast.show({
				variant: "undo",
				message: `Blocked ${username}`,
				durationMs: 3000,
			});
			onClose();
		} catch (err) {
			toast.error(
				errorMessage(err, "Couldn't block them. Try again.", OFFLINE),
			);
		}
		refreshFriends();
	}

	return (
		<Modal title={username} onClose={onClose} grouped>
			<div className="fr-found fr-profile">
				<Avatar username={username} className="fr-avatar-lg" />
				<b className="fr-found-name">{username}</b>
				<span className="fr-muted">Friends since {monthDay(friend.since)}</span>
			</div>
			<ListGroup footer="They aren't told when you remove, block or report them.">
				<ListRow label="Remove Friend" destructive onClick={remove} />
				<ListRow label={`Block ${username}`} destructive onClick={block} />
				<ListRow
					label={`Report ${username}`}
					destructive
					onClick={() => setReporting(true)}
				/>
			</ListGroup>
		</Modal>
	);
}
