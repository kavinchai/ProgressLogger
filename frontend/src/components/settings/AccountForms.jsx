// The Account forms: username, email, password and deleting the account.
import { useState } from "react";
import { Trash2 } from "lucide-react";
import useAuthStore from "../../store/authStore";
import { clearOutbox } from "../../store/outboxStore";
import api from "../../api";
import { errorMessage } from "../../utils/errors";
import { signInWithApple } from "../../native/appleSignIn";
import { CurrentPassword, Field, FormActions } from "./SettingsParts";

const MIN_PASSWORD = 6;

// Accounts created with Apple have no password until they set one, so the
// account forms skip "Current Password" for them (hasPassword false).
export function UsernameForm({ hasPassword, onDone, onCancel }) {
	const login = useAuthStore((s) => s.login);
	const [newUsername, setNewUsername] = useState("");
	const [currentPassword, setCurrentPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);

	async function handleSubmit(e) {
		e.preventDefault();
		if (busy) return;
		setError(null);
		setBusy(true);
		try {
			const res = await api.put(
				"/profile/credentials",
				hasPassword
					? { currentPassword, newUsername: newUsername.trim() }
					: { newUsername: newUsername.trim() },
			);
			login(res.data.username);
			onDone();
		} catch (err) {
			setError(errorMessage(err, "Failed to change username."));
		} finally {
			setBusy(false);
		}
	}

	return (
		<form className="settings-form" onSubmit={handleSubmit}>
			<div className="settings-fields settings-fields-2">
				<Field id="newUsername" label="New Username">
					<input
						id="newUsername"
						type="text"
						autoComplete="username"
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						className="settings-input"
						value={newUsername}
						onChange={(e) => setNewUsername(e.target.value)}
						minLength={3}
						maxLength={50}
						required
					/>
				</Field>
				{hasPassword && (
					<CurrentPassword
						value={currentPassword}
						onChange={setCurrentPassword}
					/>
				)}
			</div>
			{error && <p className="settings-error">{error}</p>}
			<FormActions
				submitLabel="Save Username"
				busy={busy}
				onCancel={onCancel}
			/>
		</form>
	);
}

export function EmailForm({ currentEmail, hasPassword, onDone, onCancel }) {
	const [email, setEmail] = useState("");
	const [currentPassword, setCurrentPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);

	async function handleSubmit(e) {
		e.preventDefault();
		if (busy) return;
		setError(null);
		const newEmail = email.trim();
		if (newEmail === currentEmail) {
			setError("That's already your email.");
			return;
		}
		setBusy(true);
		try {
			if (hasPassword) {
				await api.post("/profile/verify-password", {
					password: currentPassword,
				});
			}
			await api.put("/profile/email", { email: newEmail });
			onDone(newEmail);
		} catch (err) {
			setError(errorMessage(err, "Failed to change email."));
		} finally {
			setBusy(false);
		}
	}

	return (
		<form className="settings-form" onSubmit={handleSubmit}>
			<div className="settings-fields settings-fields-2">
				<Field id="newEmail" label="New Email">
					<input
						id="newEmail"
						type="email"
						autoComplete="email"
						className="settings-input"
						placeholder={currentEmail}
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
					/>
				</Field>
				{hasPassword && (
					<CurrentPassword
						value={currentPassword}
						onChange={setCurrentPassword}
					/>
				)}
			</div>
			{error && <p className="settings-error">{error}</p>}
			<FormActions submitLabel="Save Email" busy={busy} onCancel={onCancel} />
		</form>
	);
}

export function PasswordForm({ hasPassword, onDone, onCancel }) {
	const [form, setForm] = useState({ current: "", next: "", confirm: "" });
	const [show, setShow] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);
	const type = show ? "text" : "password";
	const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

	async function handleSubmit(e) {
		e.preventDefault();
		if (busy) return;
		setError(null);
		if (form.next.length < MIN_PASSWORD) {
			setError(`New password must be at least ${MIN_PASSWORD} characters.`);
			return;
		}
		if (form.next !== form.confirm) {
			setError("Passwords don't match.");
			return;
		}
		setBusy(true);
		try {
			await api.put(
				"/profile/credentials",
				hasPassword
					? { currentPassword: form.current, newPassword: form.next }
					: { newPassword: form.next },
			);
			onDone();
		} catch (err) {
			setError(errorMessage(err, "Failed to change password."));
		} finally {
			setBusy(false);
		}
	}

	return (
		<form className="settings-form" onSubmit={handleSubmit}>
			<div className="settings-fields">
				{hasPassword && (
					<Field id="currentPassword" label="Current Password">
						<input
							id="currentPassword"
							type={type}
							autoComplete="current-password"
							className="settings-input"
							value={form.current}
							onChange={set("current")}
							required
						/>
					</Field>
				)}
				<Field id="newPassword" label="New Password">
					<input
						id="newPassword"
						type={type}
						autoComplete="new-password"
						className="settings-input"
						value={form.next}
						onChange={set("next")}
						required
					/>
				</Field>
				<Field id="confirmPassword" label="Confirm New Password">
					<input
						id="confirmPassword"
						type={type}
						autoComplete="new-password"
						className="settings-input"
						value={form.confirm}
						onChange={set("confirm")}
						required
					/>
				</Field>
			</div>
			<label className="settings-check">
				<input
					type="checkbox"
					checked={show}
					onChange={(e) => setShow(e.target.checked)}
				/>
				Show Passwords
			</label>
			<p className="settings-hint">At least {MIN_PASSWORD} characters.</p>
			{error && <p className="settings-error">{error}</p>}
			<FormActions
				submitLabel={hasPassword ? "Update Password" : "Set Password"}
				busy={busy}
				onCancel={onCancel}
			/>
		</form>
	);
}

export function DeleteAccountForm({ hasPassword, onDeleted }) {
	const [currentPassword, setCurrentPassword] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);

	async function handleSubmit(e) {
		e.preventDefault();
		if (busy) return;
		setError(null);
		setBusy(true);
		try {
			if (hasPassword) {
				await api.post("/profile/delete-account", {
					password: currentPassword,
				});
			} else {
				// No password: confirm with Apple instead.
				const creds = await signInWithApple();
				if (!creds) {
					setBusy(false);
					return;
				}
				await api.post("/profile/delete-account", {
					appleIdentityToken: creds.identityToken,
				});
			}
			clearOutbox();
			onDeleted();
		} catch (err) {
			setError(errorMessage(err, "Failed to delete account."));
			setBusy(false);
		}
	}

	return (
		<form className="settings-form settings-delete" onSubmit={handleSubmit}>
			<span className="settings-delete-icon" aria-hidden="true">
				<Trash2 size={22} strokeWidth={2.2} />
			</span>
			<p className="settings-delete-text">
				This permanently deletes your account and all your workouts, meals,
				weight and steps. It can't be undone.
			</p>
			{hasPassword ? (
				<div className="settings-fields">
					<CurrentPassword
						value={currentPassword}
						onChange={setCurrentPassword}
					/>
				</div>
			) : (
				<p className="settings-delete-text">
					You'll confirm with Apple before it's deleted.
				</p>
			)}
			{error && <p className="settings-error">{error}</p>}
			<button
				className="btn btn-danger settings-delete-btn"
				type="submit"
				disabled={busy}
			>
				{busy ? "Deleting…" : "Permanently Delete"}
			</button>
		</form>
	);
}
