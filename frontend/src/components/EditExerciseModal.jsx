import { useState } from "react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import { tapDelete, tapSuccess } from "../native/haptics";
import Modal from "./Modal";
import useWeightUnit from "../hooks/useWeightUnit";
import SetTable from "./SetTable";
import { exercisesToForm, exercisesToPayload } from "../utils/workout";
import "./WorkoutBuilderModal.css";

/**
 * exerciseSets: all SetDTO rows for one exercise name in a session.
 * lastSets: the exercise's sets from the session before; bodyWeight: the
 * weigh-in for sessionDate (both from the page, which already has them).
 */
export default function EditExerciseModal({
	sessionId,
	exerciseName,
	exerciseSets,
	sessionDate,
	lastSets = [],
	bodyWeight = null,
	onWeightLogged,
	onClose,
	onSaved,
}) {
	const { unit } = useWeightUnit();

	const [exercise, setExercise] = useState(
		() => exercisesToForm([{ exerciseName, sets: exerciseSets }], unit)[0],
	);
	const [err, setErr] = useState("");
	const [saving, setSaving] = useState(false);
	const [deletePhase, setDeletePhase] = useState(null); // null | 'confirm' | 'deleted' | 'undoing' | 'undone'

	async function submit(e) {
		e.preventDefault();
		if (saving) return;
		setErr("");
		const [saved] = exercisesToPayload([exercise], unit, {
			lastSetsFor: () => lastSets,
			bodyWeightLbs: bodyWeight?.weightLbs ?? null,
		});
		if (!saved) {
			setErr("Tick at least one set, or delete this exercise.");
			return;
		}
		setSaving(true);
		try {
			const mappedSets = saved.sets;

			await api.post("/workouts/" + sessionId + "/exercises", {
				exerciseName,
				sets: mappedSets,
			});
			tapSuccess();
			onSaved();
			onClose();
		} catch (ex) {
			setErr(errorMessage(ex, "Failed to save."));
		} finally {
			setSaving(false);
		}
	}

	async function deleteExercise() {
		if (saving) return;
		setSaving(true);
		try {
			await api.delete("/workouts/" + sessionId + "/exercises", {
				params: { name: exerciseName },
			});
			tapDelete();
			onSaved();
			setDeletePhase("deleted");
		} catch (ex) {
			setErr(
				errorMessage(
					ex,
					"Failed to delete.",
					"You're offline. Connect to delete this.",
				),
			);
			setDeletePhase(null);
		} finally {
			setSaving(false);
		}
	}

	async function handleUndo() {
		setDeletePhase("undoing");
		try {
			await api.post("/undo");
			onSaved();
			setDeletePhase("undone");
		} catch {
			setErr("Undo failed.");
			setDeletePhase("deleted");
		}
	}

	return (
		<Modal
			title={exerciseName}
			onClose={onClose}
			form={{ id: "edit-exercise-form", saving }}
		>
			<form id="edit-exercise-form" className="modal-form" onSubmit={submit}>
				{err && <div className="modal-error">{err}</div>}

				<div className="sheet-group sheet-group--padded">
					<SetTable
						exercise={exercise}
						onChange={setExercise}
						lastSets={lastSets}
						bodyWeight={bodyWeight}
						date={sessionDate}
						onWeightLogged={onWeightLogged}
					/>
				</div>

				<div className="sheet-group sheet-group--spaced">
					{!deletePhase && (
						<button
							type="button"
							className="sheet-row-button sheet-row-button--danger"
							onClick={() => setDeletePhase("confirm")}
							disabled={saving}
						>
							Delete exercise
						</button>
					)}
					{deletePhase === "confirm" && (
						<>
							<button
								type="button"
								className="sheet-row-button sheet-row-button--danger"
								onClick={deleteExercise}
								disabled={saving}
							>
								Confirm delete
							</button>
							<button
								type="button"
								className="sheet-row-button"
								onClick={() => setDeletePhase(null)}
							>
								Keep exercise
							</button>
						</>
					)}
					{deletePhase === "deleted" && (
						<>
							<div className="sheet-row-note">Exercise deleted.</div>
							<button
								type="button"
								className="sheet-row-button"
								onClick={handleUndo}
							>
								Undo
							</button>
							<button
								type="button"
								className="sheet-row-button"
								onClick={onClose}
							>
								Done
							</button>
						</>
					)}
					{deletePhase === "undoing" && (
						<div className="sheet-row-note">Restoring…</div>
					)}
					{deletePhase === "undone" && (
						<>
							<div className="sheet-row-note">Restored.</div>
							<button
								type="button"
								className="sheet-row-button"
								onClick={onClose}
							>
								OK
							</button>
						</>
					)}
				</div>
			</form>
		</Modal>
	);
}
