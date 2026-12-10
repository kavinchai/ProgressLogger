import { useEffect, useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import api from "../../api";
import Modal from "../Modal";
import Avatar from "../Avatar";
import { ListGroup, ListRow } from "../ios/Ios";
import { useToast } from "../Toast";
import { refreshFriends } from "../../hooks/useFriends";
import { errorMessage } from "../../utils/errors";
import { shortAgo } from "../../utils/friends";
import { enablePush } from "../../native/push";
import { tapLight, tapSuccess } from "../../native/haptics";

// How long an answered invite stays to animate out (Friends.css): an accepted
// one shows ✓ Friends, then folds away; a declined one slides away at once.
const LEAVE_MS = { accepted: 1100, declined: 500 };

/**
 * Opened from the bell: Add friend, invitations to answer, and who accepted
 * your invites. Opening it marks the acceptances as seen.
 */
export default function NotificationsSheet({
	incoming,
	activity,
	onAddFriend,
	onClose,
}) {
	const toast = useToast();
	// Invites just answered, kept in place while they animate out even if the
	// list reloads meanwhile: id → { invite, state, at }.
	const [answered, setAnswered] = useState({});
	const rows = incoming.filter((i) => !answered[i.id]);
	Object.values(answered)
		.sort((a, b) => a.at - b.at)
		.forEach((a) => rows.splice(a.at, 0, a.invite));
	const stateOf = (id) => answered[id]?.state;
	const forget = (id) => setAnswered(({ [id]: _, ...rest }) => rest);
	const unseen = activity.some((a) => !a.seen);

	useEffect(() => {
		// The place to ask for notifications: iOS only shows its prompt once.
		enablePush();
		if (unseen)
			api
				.post("/friends/seen")
				.then(refreshFriends)
				.catch(() => {});
		// Only when the sheet opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	async function answer(invite, accept) {
		// Animates straight away, like iOS; put back if the server says no.
		const state = accept ? "accepted" : "declined";
		const at = rows.indexOf(invite);
		setAnswered((a) => ({ ...a, [invite.id]: { invite, state, at } }));
		if (accept) tapSuccess();
		else tapLight();
		try {
			await api.post(
				`/friends/invites/${invite.id}/${accept ? "accept" : "decline"}`,
			);
			if (accept)
				toast.show({
					variant: "undo",
					message: `You and ${invite.username} are now friends.`,
					durationMs: 3000,
				});
			// Let the list drop it before the folded row goes.
			setTimeout(
				() =>
					Promise.resolve(refreshFriends()).finally(() => forget(invite.id)),
				LEAVE_MS[state],
			);
			return;
		} catch (err) {
			forget(invite.id);
			toast.error(
				errorMessage(
					err,
					"Couldn't answer the invite. Try again.",
					"You're offline. Connect to answer invites.",
				),
			);
		}
		refreshFriends();
	}

	return (
		<Modal title="Notifications" onClose={onClose} grouped>
			<ListGroup>
				<ListRow
					icon={<UserPlus size={17} />}
					iconColor="var(--accent)"
					label="Add Friend"
					accent
					onClick={onAddFriend}
				/>
			</ListGroup>
			{rows.length > 0 && (
				<ListGroup header="Invitations" label="Invitations">
					{rows.map((inv) => (
						<div
							key={inv.id}
							className={
								"ios-row fr-row" +
								(stateOf(inv.id) ? ` fr-row--${stateOf(inv.id)}` : "")
							}
						>
							<Avatar username={inv.username} />
							<span className="ios-row-text">
								<span className="ios-row-label fr-name">{inv.username}</span>
								<span className="ios-row-detail">
									wants to be friends · {shortAgo(inv.sentAt)}
								</span>
							</span>
							{stateOf(inv.id) === "accepted" ? (
								<span className="fr-done">
									<Check size={15} aria-hidden="true" className="icon-swap" />
									Friends
								</span>
							) : (
								<>
									<button
										type="button"
										className="fr-btn fr-btn-quiet"
										aria-label={`Decline invite from ${inv.username}`}
										disabled={!!answered[inv.id]}
										onClick={() => answer(inv, false)}
									>
										<X size={16} aria-hidden="true" />
									</button>
									<button
										type="button"
										className="fr-btn fr-btn-primary"
										aria-label={`Accept invite from ${inv.username}`}
										disabled={!!answered[inv.id]}
										onClick={() => answer(inv, true)}
									>
										Accept
									</button>
								</>
							)}
						</div>
					))}
				</ListGroup>
			)}
			{activity.length > 0 && (
				<ListGroup header="Earlier" label="Earlier">
					{activity.map((a) => (
						<div key={a.username + a.at} className="ios-row fr-row">
							<Avatar username={a.username} />
							<span className="ios-row-text">
								<span className="ios-row-label">
									{a.username} accepted your invite
								</span>
								<span className="ios-row-detail">{shortAgo(a.at)}</span>
							</span>
						</div>
					))}
				</ListGroup>
			)}
			{!rows.length && !activity.length && (
				<p className="fr-empty">No new notifications.</p>
			)}
		</Modal>
	);
}
