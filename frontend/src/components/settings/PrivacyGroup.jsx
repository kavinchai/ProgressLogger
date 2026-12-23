// Privacy: what accepted friends can see.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bug, CalendarDays, ChevronRight, Trophy } from "lucide-react";
import { ListGroup, ListRow, Switch } from "../ios/Ios";
import useWeightUnit from "../../hooks/useWeightUnit";
import usePRs from "../../hooks/usePRs";
import useAuthStore from "../../store/authStore";
import api from "../../api";
import { errorMessage } from "../../utils/errors";
import { crashReportsOn, setCrashReports } from "../../utils/crashReport";
import { isIOSApp } from "../../native/platform";
import { SavingSwitch, Tile } from "./SettingsParts";

export default function PrivacyGroup() {
	const { unit, toDisplay } = useWeightUnit();
	const username = useAuthStore((s) => s.username);
	const { data: prs } = usePRs();
	const [privacy, setPrivacy] = useState({
		shareData: false,
		shareCalendar: false,
	});
	const [privacyLoading, setPrivacyLoading] = useState(true);
	const [privacySaving, setPrivacySaving] = useState(null);
	const [privacyError, setPrivacyError] = useState(null);
	// When the current setting couldn't be read, the switches would show a
	// guessed "Off", so they stay hidden until a retry succeeds.
	const [privacyLoadFailed, setPrivacyLoadFailed] = useState(false);

	function loadPrivacy() {
		setPrivacyLoading(true);
		setPrivacyError(null);
		setPrivacyLoadFailed(false);
		api
			.get("/profile/privacy")
			.then((res) =>
				setPrivacy({
					shareData: Boolean(res.data.shareData),
					shareCalendar: Boolean(res.data.shareCalendar),
				}),
			)
			.catch(() => {
				setPrivacyError("Could not load privacy setting.");
				setPrivacyLoadFailed(true);
			})
			.finally(() => setPrivacyLoading(false));
	}

	useEffect(loadPrivacy, []);

	async function updatePrivacy(key) {
		const next = { ...privacy, [key]: !privacy[key] };
		setPrivacySaving(key);
		setPrivacyError(null);
		setPrivacy(next); // optimistic
		try {
			await api.put("/profile/privacy", next);
		} catch (err) {
			setPrivacy(privacy); // revert
			setPrivacyError(errorMessage(err, "Failed to update privacy."));
		} finally {
			setPrivacySaving(null);
		}
	}

	// Heaviest lifts; bodyweight PRs (pull-ups) are reps, not a weight to show.
	const topLifts = [...(prs ?? [])]
		.filter((p) => !p.bodyweight)
		.sort((a, b) => Number(b.maxWeightLbs) - Number(a.maxWeightLbs))
		.slice(0, 2)
		.map(
			(p) => `${p.exerciseName} ${toDisplay(Number(p.maxWeightLbs))} ${unit}`,
		);
	const leaderboardHint = topLifts.length
		? `Friends see: ${[username, ...topLifts].join(" · ")}`
		: "Your username, exercise names and best lifts";

	return (
		<ListGroup
			header="Privacy"
			label="Privacy"
			footer="Only friends you've accepted can see these. Weight, meals and steps are never shared."
		>
			{privacyLoading ? (
				<ListRow label="Loading…" />
			) : privacyLoadFailed ? (
				<ListRow label="Sharing settings">
					<button type="button" className="btn btn-sm" onClick={loadPrivacy}>
						Retry
					</button>
				</ListRow>
			) : (
				<>
					<ListRow
						label="Show My Lifts to Friends"
						detail={leaderboardHint}
						icon={<Tile icon={Trophy} />}
						iconColor="#4f46e5"
					>
						<SavingSwitch
							ariaLabel="Toggle data sharing"
							on={privacy.shareData}
							saving={privacySaving === "shareData"}
							onToggle={() => updatePrivacy("shareData")}
						/>
					</ListRow>
					<ListRow
						label="Show My Calendar to Friends"
						detail="The days you trained"
						icon={<Tile icon={CalendarDays} />}
						iconColor="#4f46e5"
					>
						<SavingSwitch
							ariaLabel="Toggle calendar sharing"
							on={privacy.shareCalendar}
							saving={privacySaving === "shareCalendar"}
							onToggle={() => updatePrivacy("shareCalendar")}
						/>
					</ListRow>
				</>
			)}
			{privacyError && (
				<p className="settings-error settings-row-note">{privacyError}</p>
			)}
			{/* A real link, so it opens in a new tab like any link; styled as a row. */}
			<Link to="/privacy" className="ios-row ios-row--button">
				<span className="ios-row-text">
					<span className="ios-row-label">Privacy Policy</span>
				</span>
				<ChevronRight
					size={16}
					className="ios-row-chevron"
					aria-hidden="true"
				/>
			</Link>
		</ListGroup>
	);
}

export function CrashReportsGroup() {
	const [on, setOn] = useState(crashReportsOn);

	function toggle() {
		setCrashReports(!on);
		setOn(!on);
	}

	return (
		<ListGroup
			header="Crash Reports"
			label="Crash Reports"
			footer={`Sends the error, page, app version and ${isIOSApp() ? "iOS" : "browser"} version. Never your name, weight, meals or workouts.`}
		>
			<ListRow
				label="Send Crash Reports"
				detail="Helps fix problems faster"
				icon={<Tile icon={Bug} />}
				iconColor="#4f46e5"
			>
				<Switch checked={on} onChange={toggle} label="Send Crash Reports" />
			</ListRow>
		</ListGroup>
	);
}
