import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
	Flame,
	Footprints,
	KeyRound,
	Mail,
	Moon,
	Ruler,
	Sparkles,
	Trash2,
	User,
} from "lucide-react";
import Modal from "../components/Modal";
import {
	ListGroup,
	ListRow,
	PageHeader,
	SegmentedControl,
} from "../components/ios/Ios";
import { EditRow, Tile } from "../components/settings/SettingsParts";
import {
	DEFAULT_STEPS_GOAL,
	GoalsForm,
	StepsGoalForm,
} from "../components/settings/GoalsForms";
import {
	DeleteAccountForm,
	EmailForm,
	PasswordForm,
	UsernameForm,
} from "../components/settings/AccountForms";
import PrivacyGroup, {
	CrashReportsGroup,
} from "../components/settings/PrivacyGroup";
import DataGroup from "../components/settings/DataGroup";
import {
	AppleHealthRow,
	AppleIdRow,
	NotificationsGroup,
	SecurityGroup,
} from "../components/settings/NativeRows";
import useUserProfile from "../hooks/useUserProfile";
import useAuthStore from "../store/authStore";
import useWeightUnit from "../hooks/useWeightUnit";
import useTheme from "../hooks/useTheme";
import api from "../api";
import { forgetPush } from "../native/push";
import "./Settings.css";

// Assume a password unless the server says otherwise, so the forms never
// drop "Current Password" for an account that has one.
function signInMethods(data) {
	return {
		appleConnected: data?.appleConnected === true,
		passwordSet: data?.passwordSet !== false,
	};
}

export default function Settings() {
	const navigate = useNavigate();
	const { goals, loading, error, saveGoals } = useUserProfile();
	const { unit, toggleUnit } = useWeightUnit();
	const { mode: themeMode, setMode: setThemeMode } = useTheme();
	const username = useAuthStore((s) => s.username);
	const clearAuth = useAuthStore((s) => s.logout);

	// One editable row open at a time; "Saved!" shows on the row just saved.
	const [openRow, setOpenRow] = useState(null);
	const [savedRow, setSavedRow] = useState(null);
	const [currentEmail, setCurrentEmail] = useState("");
	const [signIn, setSignIn] = useState({
		appleConnected: false,
		passwordSet: true,
	});

	useEffect(() => {
		api
			.get("/profile/email")
			.then((res) => setCurrentEmail(res.data.email ?? ""))
			.catch(() => {});
		api
			.get("/profile/sign-in")
			.then((res) => setSignIn(signInMethods(res.data)))
			.catch(() => {});
	}, []);

	useEffect(() => {
		if (!savedRow) return;
		const t = setTimeout(() => setSavedRow(null), 3000);
		return () => clearTimeout(t);
	}, [savedRow]);

	function toggleRow(row) {
		setSavedRow(null);
		setOpenRow((current) => (current === row ? null : row));
	}

	function finishRow(row) {
		setOpenRow(null);
		setSavedRow(row);
	}

	function logout() {
		// Removing this phone first, while still signed in.
		forgetPush();
		api.post("/auth/logout").catch(() => {});
		clearAuth();
	}

	const goalsSummary = loading
		? "Loading…"
		: `${goals.calorieTargetTraining.toLocaleString()} / ${goals.calorieTargetRest.toLocaleString()} kcal · ${goals.proteinTarget} g`;

	return (
		<div className="page settings-page">
			<PageHeader title="Settings" />

			<ListGroup header="Goals" label="Goals">
				<EditRow
					label="Calorie & Protein Goals"
					icon={Flame}
					iconColor="#d9622b"
					detail={goalsSummary}
					saved={savedRow === "goals"}
					open={openRow === "goals"}
					disabled={loading}
					onToggle={() => toggleRow("goals")}
					ownSheet
				>
					<GoalsForm
						goals={goals}
						error={error}
						saveGoals={saveGoals}
						onSaved={() => finishRow("goals")}
						onCancel={() => toggleRow("goals")}
					/>
				</EditRow>
				<EditRow
					label="Daily Steps Goal"
					icon={Footprints}
					iconColor="#2f7ad6"
					value={
						loading
							? "Loading…"
							: `${(goals.stepsTarget ?? DEFAULT_STEPS_GOAL).toLocaleString()} steps`
					}
					saved={savedRow === "steps"}
					open={openRow === "steps"}
					disabled={loading}
					onToggle={() => toggleRow("steps")}
					ownSheet
				>
					<StepsGoalForm
						goals={goals}
						error={error}
						saveGoals={saveGoals}
						onSaved={() => finishRow("steps")}
						onCancel={() => toggleRow("steps")}
					/>
				</EditRow>
			</ListGroup>

			<ListGroup header="Preferences" label="Preferences">
				<ListRow
					label="Weight Unit"
					icon={<Tile icon={Ruler} />}
					iconColor="#5c5f6b"
				>
					<SegmentedControl
						className="settings-seg settings-seg--unit"
						label="Weight Unit"
						options={[
							{ value: "lbs", label: "lbs" },
							{ value: "kg", label: "kg" },
						]}
						value={unit}
						onChange={(next) => next !== unit && toggleUnit()}
					/>
				</ListRow>
				<ListRow label="Theme" icon={<Tile icon={Moon} />} iconColor="#3a3d46">
					<SegmentedControl
						className="settings-seg"
						label="Theme"
						options={[
							{ value: "light", label: "Light" },
							{ value: "dark", label: "Dark" },
							{ value: "system", label: "System" },
						]}
						value={themeMode}
						onChange={setThemeMode}
					/>
				</ListRow>
			</ListGroup>

			<PrivacyGroup />

			<CrashReportsGroup />

			<NotificationsGroup />

			<ListGroup header="Integrations" label="Integrations">
				<ListRow
					icon={<Tile icon={Sparkles} />}
					iconColor="#c06a3f"
					label="Claude Integration"
					value="Set Up"
					chevron
					onClick={() => navigate("/claude-setup")}
				/>
				<AppleHealthRow />
			</ListGroup>

			<DataGroup />

			<ListGroup header="Account" label="Account">
				<EditRow
					label="Username"
					icon={User}
					iconColor="#7b7f8c"
					value={username ?? "—"}
					saved={savedRow === "username"}
					open={openRow === "username"}
					onToggle={() => toggleRow("username")}
				>
					<UsernameForm
						hasPassword={signIn.passwordSet}
						onDone={() => finishRow("username")}
						onCancel={() => toggleRow("username")}
					/>
				</EditRow>
				<EditRow
					label="Email"
					icon={Mail}
					iconColor="#2f7ad6"
					value={currentEmail || "—"}
					saved={savedRow === "email"}
					open={openRow === "email"}
					onToggle={() => toggleRow("email")}
				>
					<EmailForm
						currentEmail={currentEmail}
						hasPassword={signIn.passwordSet}
						onDone={(newEmail) => {
							setCurrentEmail(newEmail);
							finishRow("email");
						}}
						onCancel={() => toggleRow("email")}
					/>
				</EditRow>
				<AppleIdRow
					connected={signIn.appleConnected}
					onConnected={(data) => setSignIn(signInMethods(data))}
				/>
				<EditRow
					label="Password"
					icon={KeyRound}
					iconColor="#7b7f8c"
					value={signIn.passwordSet ? "••••••••" : "Not set"}
					saved={savedRow === "password"}
					open={openRow === "password"}
					onToggle={() => toggleRow("password")}
				>
					<PasswordForm
						hasPassword={signIn.passwordSet}
						onDone={() => {
							setSignIn((current) => ({ ...current, passwordSet: true }));
							finishRow("password");
						}}
						onCancel={() => toggleRow("password")}
					/>
				</EditRow>
				<ListRow
					icon={<Tile icon={Trash2} />}
					iconColor="#c4361c"
					label="Delete Account"
					chevron
					aria-haspopup="dialog"
					onClick={() => toggleRow("delete")}
				/>
			</ListGroup>
			{openRow === "delete" && (
				<Modal title="Delete Account" onClose={() => toggleRow("delete")}>
					<DeleteAccountForm
						hasPassword={signIn.passwordSet}
						onDeleted={clearAuth}
					/>
				</Modal>
			)}

			<SecurityGroup />

			<ListGroup label="Log Out" className="settings-logout">
				<ListRow label="Log Out" destructive onClick={logout} />
			</ListGroup>
		</div>
	);
}
