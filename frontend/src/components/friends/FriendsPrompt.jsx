import { UserPlus } from "lucide-react";

/** Shown on the leaderboard and calendar until you have a friend. */
export default function FriendsPrompt({ title, text, onAddFriend }) {
	return (
		<div className="fr-card fr-prompt">
			<b>{title}</b>
			<span className="fr-muted">{text}</span>
			<button type="button" className="btn btn-primary" onClick={onAddFriend}>
				<UserPlus size={16} aria-hidden="true" /> Add Friend
			</button>
		</div>
	);
}
