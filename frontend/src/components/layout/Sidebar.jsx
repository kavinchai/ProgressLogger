import { NavLink } from "react-router-dom";
import useAuthStore from "../../store/authStore";
import api from "../../api";
import { forgetPush } from "../../native/push";
import "./Sidebar.css";
import "../friends/Friends.css";

const navItems = [
	{ to: "/today", label: "Today" },
	{ to: "/history", label: "History" },
	{ to: "/progress", label: "Progress" },
	{ to: "/community", label: "Community" },
	{ to: "/settings", label: "Settings" },
];

/** communityBadge: new invites and acceptances, also shown on Community's bell. */
export default function Sidebar({ communityBadge: badge = 0 }) {
	const username = useAuthStore((state) => state.username);
	const clearAuth = useAuthStore((state) => state.logout);

	function logout() {
		// Removing this phone first, while still signed in.
		forgetPush();
		api.post("/auth/logout").catch(() => {});
		clearAuth();
	}

	return (
		<aside className="sidebar">
			<div className="sidebar-logo">
				<img className="brand-mark" src="/favicon.svg" alt="" />
				Progress Logger
			</div>

			<nav className="sidebar-nav">
				{navItems.map(({ to, label }) => (
					<NavLink
						key={to}
						to={to}
						aria-label={
							to === "/community" && badge
								? `${label}, ${badge} new`
								: undefined
						}
						className={({ isActive }) =>
							"sidebar-link" + (isActive ? " active" : "")
						}
					>
						{label}
						{to === "/community" && badge > 0 && (
							<span className="fr-tab-badge" aria-hidden="true">
								{badge > 99 ? "99+" : badge}
							</span>
						)}
					</NavLink>
				))}
			</nav>

			<div className="sidebar-footer">
				<div className="sidebar-user">
					<span className="muted">{username ?? "user"}</span>
				</div>
				<button className="sidebar-logout" onClick={logout}>
					Log Out
				</button>
			</div>
		</aside>
	);
}
