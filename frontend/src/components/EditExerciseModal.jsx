import { useState } from "react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import { tapDelete, tapSuccess } from "../native/haptics";
import Modal from "./Modal";
import useAutoSave from "../hooks/useAutoSave";
import useWeightUnit from "../hooks/useWeightUnit";
import SetTable from "./SetTable";
import TypoCheck from "./TypoCheck";
import { exercisesToForm, exercisesToPayload } from "../utils/workout";
import { findLiftTypo, replaceWeight } from "../utils/typo";
import "./WorkoutBuilderModal.css";

/**
 * exerciseSets: all SetDTO rows for one exercise name in a session.
 * lastSets: the exercise's sets from the session before; bodyWeight: the
 * weigh-in for sessionDate; workouts: every logged one (all from the page,
 * which already has them). unsaved: exerciseSets has sets not logged yet.
 */
export default function EditExerciseModal({
	sessionId,
	exerciseName,
	exerciseSets,
	sessionDate,
	lastSets = [],
	bodyWeight = null,
	workouts = [],
	unsaved = false,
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

	// Saves as you go: on leaving a field, and on Done or closing. With no
	// ticked set there's nothing to save (Delete Exercise removes it), and a
	// deleted exercise isn't saved back.
	const [payload] = exercisesToPayload([exercise], unit, {
		lastSetsFor: () => lastSets,
		bodyWeightLbs: bodyWeight?.weightLbs ?? null,
		workouts,
	});
	const [kept, setKept] = useState([]);
	const typo = findLiftTypo([exercise], {
		lastSetsFor: () => lastSets,
		workouts,
		unit,
		kept,
	});
	const auto = useAutoSave({
		values: exercise,
		hold: Boolean(typo),
		unsaved,
		ready: Boolean(payload) && (!deletePhase || deletePhase === "confirm"),
		save: async () => {
			await api.post(`/workouts/${sessionId}/exercises`, {
				exerciseName,
				sets: payload.sets,
			});
			tapSuccess();
			onSaved({ setsLogged: true });
		},
		onClose,
	});

	async function deleteExercise() {
		if (saving) return;
		setSaving(true);
		try {
			await api.delete(`/workouts/${sessionId}/exercises`, {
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
		<Modal title={exerciseName} onClose={auto.close} form={{ done: true }}>
			<form
				className="modal-form"
				onBlur={auto.flush}
				onSubmit={(e) => {
					e.preventDefault();
					auto.close();
				}}
			>
				{(err || auto.error) && (
					<div className="modal-error">{err || auto.error}</div>
				)}

				{auto.held && (
					<TypoCheck
						typo={{ ...typo, name: null }}
						unit={unit}
						usualLabel="Your best is"
						onUse={(fix) =>
							setExercise((prev) => replaceWeight(prev, typo.value, fix))
						}
						onKeep={(value) => setKept((prev) => [...prev, value])}
					/>
				)}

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
							Delete Exercise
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
								Confirm Delete
							</button>
							<button
								type="button"
								className="sheet-row-button"
								onClick={() => setDeletePhase(null)}
							>
								Keep Exercise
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
