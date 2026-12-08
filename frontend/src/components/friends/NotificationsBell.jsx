import { Bell } from "lucide-react";

/** The bell by the Community title, with a red count of new things. */
export default function NotificationsBell({ count, onClick }) {
	return (
		<button
			type="button"
			className="fr-bell"
			aria-label={count ? `Notifications, ${count} new` : "Notifications"}
			onClick={onClick}
		>
			<Bell size={20} aria-hidden="true" />
			{count > 0 && (
				<span className="fr-badge" aria-hidden="true">
					{count > 99 ? "99+" : count}
				</span>
			)}
		</button>
	);
}
