// Rows that only show in the iOS app: Apple ID, Apple Health, Face ID and
// notifications.
import { useEffect, useState } from "react";
import { Apple, Bell, Heart, ScanFace } from "lucide-react";
import { ListGroup, ListRow } from "../ios/Ios";
import api from "../../api";
import { errorMessage } from "../../utils/errors";
import { formatDateShort as formatDate, localDateStr } from "../../utils/date";
import {
	connectHealth,
	isAutoStepsOn,
	isAutoWeightOn,
	isHealthConnected,
	isHealthSupported,
	lastHealthSync,
	setAutoSteps,
	setAutoWeight,
	syncHealth,
} from "../../native/health";
import {
	isAppleSignInAvailable,
	signInWithApple,
} from "../../native/appleSignIn";
import {
	biometryType,
	isLockOn,
	setLockOn,
	unlockWithBiometrics,
} from "../../native/biometricLock";
import { isPushSupported } from "../../native/push";
import { SavingSwitch, Tile } from "./SettingsParts";

// ── Sign in with Apple (iOS app only) ───────────────────────────────────────

export function AppleIdRow({ connected, onConnected }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);

	if (!isAppleSignInAvailable()) return null;

	async function connect() {
		setError(null);
		let creds;
		try {
			creds = await signInWithApple();
		} catch {
			setError("Sign in with Apple didn't work. Try again.");
			return;
		}
		if (!creds) return;
		setBusy(true);
		try {
			const res = await api.post("/profile/apple", {
				identityToken: creds.identityToken,
				authorizationCode: creds.authorizationCode,
			});
			onConnected(res.data);
		} catch (err) {
			setError(errorMessage(err, "Couldn't connect your Apple ID."));
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<ListRow
				label="Apple ID"
				icon={<Tile icon={Apple} />}
				iconColor="#111318"
				detail={
					connected
						? "Sign in with Apple opens this account"
						: "Use Sign in with Apple for this account"
				}
			>
				{connected ? (
					<span className="ios-row-value">Connected</span>
				) : (
					<button
						type="button"
						className="btn btn-sm"
						aria-label="Connect Apple ID"
						disabled={busy}
						onClick={connect}
					>
						{busy ? "Connecting…" : "Connect"}
					</button>
				)}
			</ListRow>
			{error && <p className="settings-error settings-row-note">{error}</p>}
		</>
	);
}

// ── Face ID unlock (iOS app only) ───────────────────────────────────────────

export function SecurityGroup() {
	const [type, setType] = useState("none");
	const [on, setOn] = useState(isLockOn);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		biometryType().then(setType);
	}, []);

	if (type === "none") return null;
	const name = type === "touchID" ? "Touch ID" : "Face ID";

	async function toggle() {
		if (on) {
			setLockOn(false);
			setOn(false);
			return;
		}
		// Check it works before turning it on, so nobody gets locked out.
		setBusy(true);
		const ok = await unlockWithBiometrics(`Turn on ${name} unlock`);
		setBusy(false);
		if (ok) {
			setLockOn(true);
			setOn(true);
		}
	}

	return (
		<ListGroup header="Security" label="Security">
			<ListRow
				label={`Unlock with ${name}`}
				icon={<Tile icon={ScanFace} />}
				iconColor="#2f8f5b"
				detail={`Asks for ${name} when you open the app after 5 hours away.`}
			>
				<SavingSwitch
					ariaLabel={`Unlock with ${name}`}
					on={on}
					saving={busy}
					onToggle={toggle}
				/>
			</ListRow>
		</ListGroup>
	);
}

// ── Apple Health (iOS app only) ─────────────────────────────────────────────

const MANUAL_SYNC_DAYS = 30;

function plural(n, one, many) {
	return `${n} ${n === 1 ? one : many}`;
}

export function AppleHealthRow() {
	const [connected, setConnected] = useState(isHealthConnected);
	const [autoSteps, setAutoStepsState] = useState(isAutoStepsOn);
	const [autoWeight, setAutoWeightState] = useState(isAutoWeightOn);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState(null);
	const [error, setError] = useState(null);

	if (!isHealthSupported()) return null;

	async function run(action) {
		setBusy(true);
		setMessage(null);
		setError(null);
		try {
			const r = await action();
			setConnected(isHealthConnected());
			setMessage(
				`Imported ${plural(r.steps, "day", "days")} of steps and ${plural(r.weights, "weigh-in", "weigh-ins")}.`,
			);
		} catch (err) {
			setError(err.message ?? "Couldn't import from Apple Health.");
		} finally {
			setBusy(false);
		}
	}

	function toggleAutoSteps() {
		const next = !autoSteps;
		setAutoSteps(next);
		setAutoStepsState(next);
	}

	function toggleAutoWeight() {
		const next = !autoWeight;
		setAutoWeight(next);
		setAutoWeightState(next);
	}

	const synced = lastHealthSync();
	const hint = connected
		? synced
			? `Last synced ${formatDate(localDateStr(new Date(synced)))}`
			: "Connected"
		: "Import steps and body weight";

	return (
		<>
			<ListRow
				label="Apple Health"
				detail={hint}
				icon={<Tile icon={Heart} />}
				iconColor="#e0457b"
			>
				<button
					type="button"
					className="btn btn-sm"
					disabled={busy}
					onClick={() =>
						run(connected ? () => syncHealth(MANUAL_SYNC_DAYS) : connectHealth)
					}
				>
					{busy ? "Importing…" : connected ? "Sync Now" : "Connect"}
				</button>
			</ListRow>
			{connected && (
				<>
					<ListRow
						label="Update Steps Automatically"
						detail="From Apple Health, each time you open the app"
					>
						<SavingSwitch
							ariaLabel="Update Steps Automatically"
							on={autoSteps}
							onToggle={toggleAutoSteps}
						/>
					</ListRow>
					<ListRow
						label="Update Weight Automatically"
						detail="Adds new weigh-ins and keeps weights you typed"
					>
						<SavingSwitch
							ariaLabel="Update Weight Automatically"
							on={autoWeight}
							onToggle={toggleAutoWeight}
						/>
					</ListRow>
				</>
			)}
			{message && <p className="settings-row-note">{message}</p>}
			{error && <p className="settings-error settings-row-note">{error}</p>}
		</>
	);
}

// ── Notifications (iOS app only) ────────────────────────────────────────────

export function NotificationsGroup() {
	const [friends, setFriends] = useState(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(null);
	const supported = isPushSupported();

	useEffect(() => {
		if (!supported) return;
		api
			.get("/notifications/settings")
			.then((res) => setFriends(Boolean(res.data.friends)))
			.catch(() => {});
	}, [supported]);

	if (!supported || friends === null) return null;

	async function toggle() {
		const next = !friends;
		setFriends(next);
		setSaving(true);
		setError(null);
		try {
			await api.put("/notifications/settings", { friends: next });
		} catch (err) {
			setFriends(!next);
			setError(errorMessage(err, "Couldn't save the notification setting."));
		} finally {
			setSaving(false);
		}
	}

	return (
		<ListGroup header="Notifications" label="Notifications">
			<ListRow
				label="Friend Notifications"
				detail="Invites, and when someone accepts yours"
				icon={<Tile icon={Bell} />}
				iconColor="#e5484d"
			>
				<SavingSwitch
					ariaLabel="Friend Notifications"
					on={friends}
					saving={saving}
					onToggle={toggle}
				/>
			</ListRow>
			{error && <p className="settings-error settings-row-note">{error}</p>}
		</ListGroup>
	);
}
