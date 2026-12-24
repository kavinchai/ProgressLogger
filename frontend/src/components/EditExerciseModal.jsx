import { useRef, useState } from "react";
import api from "../api";
import { errorMessage } from "../utils/errors";
import { tapDelete, tapSuccess } from "../native/haptics";
import Modal from "./Modal";
import useAutoSave from "../hooks/useAutoSave";
import useWeightUnit from "../hooks/useWeightUnit";
import SetTable from "./SetTable";
import SheetField from "./SheetField";
import TypoCheck from "./TypoCheck";
import {
	canonicalExerciseName,
	exercisesToForm,
	exercisesToPayload,
} from "../utils/workout";
import { findLiftTypo, replaceWeight } from "../utils/typo";
import { savedName, withoutExercise } from "../utils/pendingChanges";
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
	// The name it's saved under, and what's typed after Rename Exercise (null
	// before). The sets keep the kind and units of the name it opened with.
	const savedAs = useRef(exerciseSets[0]?.exerciseName ?? exerciseName);
	const [newName, setNewName] = useState(null);
	const others = withoutExercise(workouts, sessionId, savedAs.current);
	const typedName = newName?.trim();
	const name =
		typedName && typedName !== savedAs.current
			? savedName(typedName, others)
			: savedAs.current;
	const taken = others
		.find((w) => w.id === sessionId)
		?.exerciseSets.some(
			(s) => s.exerciseName.toLowerCase() === name.toLowerCase(),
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
		values: { exercise, name },
		hold: Boolean(typo) || taken,
		unsaved,
		ready: Boolean(payload) && (!deletePhase || deletePhase === "confirm"),
		save: async () => {
			const from = savedAs.current;
			await api.post(`/workouts/${sessionId}/exercises`, {
				exerciseName: name,
				...(name !== from && { renamedFrom: from }),
				sets: payload.sets,
			});
			savedAs.current = name;
			tapSuccess();
			onSaved();
		},
		onClose,
	});

	async function deleteExercise() {
		if (saving) return;
		setSaving(true);
		try {
			// A new name may still be on its way to the server.
			await auto.flush();
			await api.delete(`/workouts/${sessionId}/exercises`, {
				params: { name: savedAs.current },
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
			title={canonicalExerciseName(savedAs.current)}
			onClose={auto.close}
			form={{ done: true }}
		>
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

				{auto.held && taken && (
					<div className="modal-error">This workout already has {name}.</div>
				)}
				{auto.held && typo && (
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
					{!deletePhase &&
						(newName == null ? (
							<button
								type="button"
								className="sheet-row-button"
								onClick={() => setNewName(savedAs.current)}
							>
								Rename Exercise
							</button>
						) : (
							<SheetField
								label="Name"
								inputLabel="Exercise name"
								type="text"
								autoComplete="off"
								autoCorrect="off"
								autoCapitalize="words"
								autoFocus
								value={newName}
								onChange={(e) => setNewName(e.target.value)}
								enterKeyHint="done"
								onKeyDown={(e) => {
									if (e.key !== "Enter") return;
									e.preventDefault();
									e.currentTarget.blur(); // which saves it
								}}
							/>
						))}
					{!deletePhase && typedName && name !== typedName && (
						<div className="sheet-row-note">
							Saves as “{name}” to keep one name per exercise.
						</div>
					)}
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
