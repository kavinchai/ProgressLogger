import {
	BrowserRouter,
	Routes,
	Route,
	Navigate,
	useNavigate,
} from "react-router-dom";
import { useEffect, useState } from "react";
import useAuthStore from "./store/authStore";
import useTheme from "./hooks/useTheme";
import useWidgetSync from "./hooks/useWidgetSync";
import useFriends, { refreshFriends } from "./hooks/useFriends";
import { prefetchAll, refreshAll } from "./hooks/useFetch";
import {
	isAutoStepsOn,
	isHealthConnected,
	isHealthSupported,
	syncHealth,
} from "./native/health";
import { onPushOpened, refreshPush } from "./native/push";
import { startSync } from "./api/sync";
import Sidebar from "./components/layout/Sidebar";
import BottomTabBar from "./components/layout/BottomTabBar";
import PullToRefresh from "./components/PullToRefresh";
import AppLock from "./components/AppLock";
import DataLoadingScreen from "./components/DataLoadingScreen";
import SplashPage from "./pages/SplashPage";
import Community from "./pages/Community";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import Today from "./pages/Today";
import History from "./pages/History";
import Progress from "./pages/Progress";
import Settings from "./pages/Settings";
import ClaudeSetup from "./pages/ClaudeSetup";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import OfflineBanner from "./components/OfflineBanner";
import { PageBoundary } from "./components/ErrorBoundary";
import ScrollMemory from "./components/ScrollMemory";
import AchievementCelebration from "./components/achievements/AchievementCelebration";

const AUTO_SYNC_DAYS = 7;

// iOS app: if the user turned on automatic step updates, pull the last week
// of steps from Apple Health.
function syncSteps() {
	if (!(isHealthSupported() && isHealthConnected() && isAutoStepsOn())) {
		return Promise.resolve();
	}
	return syncHealth(AUTO_SYNC_DAYS, { weights: false }).catch(() => {});
}

// Pull to refresh: reload what's on screen and pick up new steps.
function refreshScreen() {
	return Promise.all([refreshAll(), syncSteps()]);
}

function AppLayout({ children }) {
	// New invites and acceptances: a count on the Community tab.
	const { badge: communityBadge } = useFriends();
	// Applies the saved theme on every page; the picker itself is in Settings.
	useTheme();

	// iOS widget: kept in sync from every page, not just Today.
	useWidgetSync();

	// Uploads what was logged offline, before the data below loads.
	useEffect(() => startSync(), []);

	// Signed in (or the app opened signed in): save everything for offline.
	// Right after signing in, a loading screen shows until it's done.
	const username = useAuthStore((state) => state.username);
	const justSignedIn = useAuthStore((state) => state.justSignedIn);
	const [saved, setSaved] = useState(() => new Set());
	useEffect(() => {
		setSaved(new Set());
		prefetchAll((piece) => setSaved((s) => new Set(s).add(piece))).then(() =>
			useAuthStore.getState().finishSignIn(),
		);
	}, [username]);

	// Notifications: register this phone once signed in (it asks after creating
	// an account and in the bell's sheet), and a tapped notification opens that
	// sheet.
	const navigate = useNavigate();
	useEffect(() => {
		refreshPush();
	}, [username]);
	useEffect(
		() =>
			onPushOpened((open) => {
				if (open === "notifications")
					navigate("/community", { state: { sheet: "notifications" } });
			}),
		[navigate],
	);

	// Update steps when the app opens, and steps and the bell count each time
	// it comes back to the foreground.
	useEffect(() => {
		function onVisible() {
			if (document.visibilityState !== "visible") return;
			syncSteps();
			refreshFriends();
		}
		syncSteps();
		document.addEventListener("visibilitychange", onVisible);
		return () => document.removeEventListener("visibilitychange", onVisible);
	}, []);
	return (
		<div className="app-layout">
			<Sidebar communityBadge={communityBadge} />
			<div className="main-content">
				<OfflineBanner />
				<PullToRefresh onRefresh={refreshScreen}>{children}</PullToRefresh>
			</div>
			<BottomTabBar communityBadge={communityBadge} />
			<AchievementCelebration />
			{justSignedIn && <DataLoadingScreen done={saved} />}
		</div>
	);
}

export default function App() {
	const authenticated = useAuthStore((state) => state.authenticated);

	if (!authenticated) {
		return (
			<BrowserRouter>
				<Routes>
					<Route path="/" element={<Community />} />
					<Route path="/splash" element={<SplashPage />} />
					<Route path="/login" element={<Login />} />
					<Route path="/forgot-password" element={<ForgotPassword />} />
					<Route path="/privacy" element={<PrivacyPolicy />} />
					<Route path="/leaderboard" element={<Navigate to="/" replace />} />
					<Route path="*" element={<Navigate to="/" replace />} />
				</Routes>
			</BrowserRouter>
		);
	}

	return (
		<BrowserRouter>
			<ScrollMemory />
			<AppLock>
				<AppLayout>
					<PageBoundary>
						<Routes>
							<Route path="/" element={<Navigate to="/today" replace />} />
							<Route path="/today" element={<Today />} />
							<Route path="/history/*" element={<History />} />
							<Route path="/progress/*" element={<Progress />} />
							<Route
								path="/weekly"
								element={<Navigate to="/history/weekly" replace />}
							/>
							<Route
								path="/total"
								element={<Navigate to="/history/total" replace />}
							/>
							<Route
								path="/strength"
								element={<Navigate to="/progress/strength" replace />}
							/>
							<Route path="/community" element={<Community />} />
							<Route
								path="/leaderboard"
								element={<Navigate to="/community" replace />}
							/>
							<Route path="/settings" element={<Settings />} />
							<Route path="/claude-setup" element={<ClaudeSetup />} />
							<Route path="/privacy" element={<PrivacyPolicy />} />
							<Route path="*" element={<Navigate to="/today" replace />} />
						</Routes>
					</PageBoundary>
				</AppLayout>
			</AppLock>
		</BrowserRouter>
	);
}
