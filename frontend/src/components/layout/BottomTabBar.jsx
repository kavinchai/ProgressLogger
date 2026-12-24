import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Home, History, TrendingUp, Users, Settings } from "lucide-react";
import { tapSelection } from "../../native/haptics";
import { navTransition } from "../../utils/navTransition";
import "./BottomTabBar.css";
import "../friends/Friends.css";

const navItems = [
	{ to: "/today", label: "Today", Icon: Home },
	{ to: "/history", label: "History", Icon: History },
	{ to: "/progress", label: "Progress", Icon: TrendingUp },
	{ to: "/community", label: "Community", Icon: Users },
	{ to: "/settings", label: "Settings", Icon: Settings },
];

/** communityBadge: new invites and acceptances, also shown on Community's bell. */
export default function BottomTabBar({ communityBadge: badge = 0 }) {
	const { pathname } = useLocation();
	const navigate = useNavigate();
	return (
		<nav className="bottom-tab-bar" aria-label="Primary">
			{navItems.map(({ to, label, Icon }) => (
				<NavLink
					key={to}
					to={to}
					aria-label={
						to === "/community" && badge ? `${label}, ${badge} new` : undefined
					}
					// Another tab fades in. Tapping the tab you're on scrolls to the
					// top and tells that page, which can reset (Today jumps back to
					// today).
					onClick={(e) => {
						e.preventDefault();
						tapSelection();
						if (pathname === to) {
							window.scrollTo({ top: 0, behavior: "smooth" });
							window.dispatchEvent(
								new CustomEvent("tab-reselect", { detail: to }),
							);
						} else {
							navTransition("tab", () => navigate(to));
						}
					}}
					className={({ isActive }) =>
						"bottom-tab-link" + (isActive ? " active" : "")
					}
				>
					<Icon
						className="bottom-tab-icon"
						size={22}
						strokeWidth={2}
						aria-hidden="true"
					/>
					<span className="bottom-tab-label">{label}</span>
					{to === "/community" && badge > 0 && (
						<span className="fr-tab-badge" aria-hidden="true">
							{badge > 99 ? "99+" : badge}
						</span>
					)}
				</NavLink>
			))}
		</nav>
	);
}
