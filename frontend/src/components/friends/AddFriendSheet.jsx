import { useState } from "react";
import api from "../../api";
import Modal from "../Modal";
import Avatar from "../Avatar";
import { useToast } from "../Toast";
import { refreshFriends } from "../../hooks/useFriends";
import { errorMessage } from "../../utils/errors";
import { monthYear } from "../../utils/friends";

const OFFLINE = "You're offline. Connect to add friends.";

/**
 * Find someone by their exact username (capitals don't matter), see who it
 * is, then send the invite. Nothing is sent until Send invite.
 */
export default function AddFriendSheet({ onClose }) {
	const toast = useToast();
	const [name, setName] = useState("");
	const [found, setFound] = useState(null);
	const [error, setError] = useState(null);
	const [busy, setBusy] = useState(false);

	async function find(e) {
		e.preventDefault();
		const username = name.trim();
		if (!username) return;
		setBusy(true);
		setError(null);
		setFound(null);
		try {
			const res = await api.get("/friends/lookup", { params: { username } });
			setFound(res.data);
		} catch (err) {
			setError(
				errorMessage(err, "Couldn't find them right now. Try again.", OFFLINE),
			);
		} finally {
			setBusy(false);
		}
	}

	// Runs a change, then shows what's true now; errors stay in the sheet.
	async function act(change, fallback) {
		setBusy(true);
		setError(null);
		try {
			await change();
		} catch (err) {
			setError(errorMessage(err, fallback, OFFLINE));
		} finally {
			setBusy(false);
			refreshFriends();
		}
	}

	const friendsNow = (username) =>
		toast.show({
			variant: "undo",
			message: `You and ${username} are now friends.`,
			durationMs: 3000,
		});

	const send = () =>
		act(async () => {
			const res = await api.post("/friends/invites", {
				username: found.username,
			});
			if (res.status === 200) {
				// They had already invited you.
				friendsNow(found.username);
			} else {
				const id = res.data?.id;
				toast.show({
					variant: "undo",
					message: `Invite sent to ${found.username}`,
					durationMs: 5000,
					action: {
						label: "Undo",
						onClick: () =>
							api
								.delete(`/friends/invites/${id}`)
								.then(refreshFriends)
								.catch(() => toast.error("Couldn't cancel the invite.")),
					},
				});
			}
			onClose();
		}, "Couldn't send the invite. Try again.");

	const cancel = () =>
		act(async () => {
			await api.delete(`/friends/invites/${found.inviteId}`);
			setFound({ ...found, relation: "NONE", inviteId: null });
		}, "Couldn't cancel the invite. Try again.");

	const accept = () =>
		act(async () => {
			await api.post(`/friends/invites/${found.inviteId}/accept`);
			setFound({ ...found, relation: "FRIENDS", inviteId: null });
			friendsNow(found.username);
		}, "Couldn't accept the invite. Try again.");

	const relation = found?.relation;

	return (
		<Modal
			title="Add friend"
			onClose={onClose}
			form={{
				id: "add-friend-form",
				saving: busy,
				disabled: !name.trim(),
				saveLabel: "Find",
				savingLabel: "Find",
			}}
		>
			<form id="add-friend-form" onSubmit={find} noValidate>
				<div className="sheet-group">
					<label className="sheet-field fr-field">
						<span className="fr-at" aria-hidden="true">
							@
						</span>
						<input
							className="sheet-field-input"
							aria-label="Username"
							placeholder="username"
							value={name}
							onChange={(e) => setName(e.target.value)}
							autoCapitalize="none"
							autoCorrect="off"
							autoComplete="off"
							spellCheck={false}
							maxLength={50}
							enterKeyHint="search"
							autoFocus
						/>
					</label>
				</div>
			</form>

			{error ? (
				<p className="fr-error" role="alert">
					{error}
				</p>
			) : relation === "SELF" ? (
				<p className="fr-error" role="alert">
					That's you.
				</p>
			) : relation === "BLOCKED" ? (
				<p className="fr-error" role="alert">
					You blocked {found.username}. Unblock them under Blocked in Friends.
				</p>
			) : (
				!found && (
					<p className="fr-hint">
						Type your friend's exact username. They can find it in Settings.
					</p>
				)
			)}

			{found && relation !== "SELF" && relation !== "BLOCKED" && (
				<div className="fr-found">
					<Avatar username={found.username} className="fr-avatar-lg" />
					<b className="fr-found-name">{found.username}</b>
					<span className="fr-muted">
						{relation === "RECEIVED"
							? "invited you"
							: `Member since ${monthYear(found.memberSince)}`}
					</span>
					{relation === "NONE" && (
						<button
							type="button"
							className="btn btn-primary fr-wide"
							onClick={send}
							disabled={busy}
						>
							Send invite
						</button>
					)}
					{relation === "FRIENDS" && <span className="fr-ok">✓ Friends</span>}
					{relation === "SENT" && (
						<span className="fr-found-row">
							<span className="fr-muted">Invite sent</span>
							<button
								type="button"
								className="fr-btn fr-btn-quiet"
								aria-label="Cancel invite"
								onClick={cancel}
								disabled={busy}
							>
								Cancel
							</button>
						</span>
					)}
					{relation === "RECEIVED" && (
						<button
							type="button"
							className="btn btn-primary fr-wide"
							onClick={accept}
							disabled={busy}
						>
							Accept
						</button>
					)}
				</div>
			)}
		</Modal>
	);
}
