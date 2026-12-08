import { ChevronRight, UserPlus } from "lucide-react";
import api from "../../api";
import Avatar from "../Avatar";
import { ListGroup, ListRow } from "../ios/Ios";
import { refreshFriends } from "../../hooks/useFriends";
import { monthDay, shortAgo } from "../../utils/friends";

const count = (n) => `${n} friend${n === 1 ? "" : "s"}`;

function sentWhen(iso) {
	const when = shortAgo(iso);
	return when === "just now" ? when : `${when} ago`;
}

/**
 * Community's Friends tab: Add friend, your friends (tap one for Remove,
 * Block and Report), invites you've sent, and people you've blocked.
 */
export default function FriendsView({
	friends,
	sent,
	blocked,
	onAddFriend,
	onOpenFriend,
}) {
	const run = (request) =>
		request()
			.catch(() => {})
			.finally(refreshFriends);

	return (
		<div className="fr-view">
			<ListGroup>
				<ListRow
					icon={<UserPlus size={17} />}
					iconColor="var(--accent)"
					label="Add friend"
					accent
					onClick={onAddFriend}
				/>
			</ListGroup>

			{friends.length ? (
				<ListGroup header={count(friends.length)} label={count(friends.length)}>
					{friends.map((f) => (
						<button
							key={f.username}
							type="button"
							className="ios-row ios-row--button fr-row"
							onClick={() => onOpenFriend(f)}
						>
							<Avatar username={f.username} />
							<span className="ios-row-text">
								<span className="ios-row-label fr-name">{f.username}</span>
								<span className="ios-row-detail">
									Friends since {monthDay(f.since)}
								</span>
							</span>
							<ChevronRight
								size={16}
								className="ios-row-chevron"
								aria-hidden="true"
							/>
						</button>
					))}
				</ListGroup>
			) : (
				<div className="fr-card fr-none">
					<b>No friends yet</b>
					<span className="fr-muted">
						Add a friend by their username to compare lifts and see when they
						train. Only friends see your lifts.
					</span>
				</div>
			)}

			{sent.length > 0 && (
				<ListGroup header="Sent" label="Sent">
					{sent.map((s) => (
						<div key={s.id} className="ios-row fr-row">
							<Avatar username={s.username} />
							<span className="ios-row-text">
								<span className="ios-row-label fr-name">{s.username}</span>
								<span className="ios-row-detail">
									Invite sent {sentWhen(s.sentAt)}
								</span>
							</span>
							<button
								type="button"
								className="fr-btn fr-btn-quiet"
								aria-label={`Cancel invite to ${s.username}`}
								onClick={() =>
									run(() => api.delete(`/friends/invites/${s.id}`))
								}
							>
								Cancel
							</button>
						</div>
					))}
				</ListGroup>
			)}

			{blocked.length > 0 && (
				<ListGroup
					header="Blocked"
					label="Blocked"
					footer="Blocked people can't find you or invite you."
				>
					{blocked.map((b) => (
						<div key={b.username} className="ios-row fr-row">
							<span className="ios-row-text">
								<span className="ios-row-label fr-name">{b.username}</span>
							</span>
							<button
								type="button"
								className="fr-btn fr-btn-quiet"
								aria-label={`Unblock ${b.username}`}
								onClick={() =>
									run(() =>
										api.delete(
											`/friends/blocks/${encodeURIComponent(b.username)}`,
										),
									)
								}
							>
								Unblock
							</button>
						</div>
					))}
				</ListGroup>
			)}
		</div>
	);
}
