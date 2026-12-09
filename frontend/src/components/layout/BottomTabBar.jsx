import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Home, History, TrendingUp, Users, Settings } from "lucide-react";
import { tapSelection } from "../../native/haptics";
import { navTransition } from "../../utils/navTransition";
import "./BottomTabBar.css";
import "../friends/Friends.css";

// Near the top of a page the bar always shows.
const TOP_ZONE = 60;
// A finger lifted this recently still counts (the page coasts on).
const COAST_MS = 1000;

/**
 * Tucks the tab bar away while you scroll down with a finger and brings it
 * back as soon as you scroll up, like iOS. Scrolling with a mouse or the
 * keyboard leaves it alone.
 */
function useTucked(pathname) {
	const [tucked, setTucked] = useState(false);
	useEffect(() => setTucked(false), [pathname]);
	useEffect(() => {
		let touching = false;
		let lifted = 0;
		let lastY = window.scrollY;
		const down = () => (touching = true);
		const up = () => {
			touching = false;
			lifted = Date.now();
		};
		const onScroll = () => {
			const y = window.scrollY;
			const dy = y - lastY;
			lastY = y;
			// A sheet putting the page back where it was isn't a scroll.
			if (document.documentElement.dataset.restoringScroll) return;
			if (y <= TOP_ZONE) setTucked(false);
			else if (touching || Date.now() - lifted < COAST_MS) {
				if (dy > 0) setTucked(true);
				else if (dy < 0) setTucked(false);
			}
		};
		document.addEventListener("touchstart", down, { passive: true });
		document.addEventListener("touchend", up);
		document.addEventListener("touchcancel", up);
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			document.removeEventListener("touchstart", down);
			document.removeEventListener("touchend", up);
			document.removeEventListener("touchcancel", up);
			window.removeEventListener("scroll", onScroll);
		};
	}, []);
	return tucked;
}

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
	const tucked = useTucked(pathname);
	return (
		<nav
			className={"bottom-tab-bar" + (tucked ? " is-tucked" : "")}
			aria-label="Primary"
		>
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
