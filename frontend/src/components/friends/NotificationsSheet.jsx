import { useEffect } from "react";
import { UserPlus, X } from "lucide-react";
import api from "../../api";
import Modal from "../Modal";
import Avatar from "../Avatar";
import { ListGroup, ListRow } from "../ios/Ios";
import { useToast } from "../Toast";
import { refreshFriends } from "../../hooks/useFriends";
import { errorMessage } from "../../utils/errors";
import { shortAgo } from "../../utils/friends";
import { enablePush } from "../../native/push";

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
		} catch (err) {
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
			{incoming.length > 0 && (
				<ListGroup header="Invitations" label="Invitations">
					{incoming.map((inv) => (
						<div key={inv.id} className="ios-row fr-row">
							<Avatar username={inv.username} />
							<span className="ios-row-text">
								<span className="ios-row-label fr-name">{inv.username}</span>
								<span className="ios-row-detail">
									wants to be friends · {shortAgo(inv.sentAt)}
								</span>
							</span>
							<button
								type="button"
								className="fr-btn fr-btn-quiet"
								aria-label={`Decline invite from ${inv.username}`}
								onClick={() => answer(inv, false)}
							>
								<X size={16} aria-hidden="true" />
							</button>
							<button
								type="button"
								className="fr-btn fr-btn-primary"
								aria-label={`Accept invite from ${inv.username}`}
								onClick={() => answer(inv, true)}
							>
								Accept
							</button>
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
			{!incoming.length && !activity.length && (
				<p className="fr-empty">No new notifications.</p>
			)}
		</Modal>
	);
}
