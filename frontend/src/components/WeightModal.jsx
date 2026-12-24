import { useState } from "react";
import api from "../api";
import { tapSuccess } from "../native/haptics";
import useAutoSave from "../hooks/useAutoSave";
import Modal from "./Modal";
import SheetField from "./SheetField";
import TypoCheck from "./TypoCheck";
import { localDateStr } from "../utils/date";
import { weighInTypo } from "../utils/typo";
import useWeightUnit from "../hooks/useWeightUnit";

/** `weights`: every weigh-in, to question one far from your last. */
export default function WeightModal({
	prefillDate,
	existing,
	weights,
	onClose,
	onSaved,
}) {
	const { unit, toDisplay, fromDisplay } = useWeightUnit();
	const date = existing?.logDate ?? prefillDate ?? localDateStr(new Date());
	const [weight, setWeight] = useState(
		existing?.weightLbs != null ? String(toDisplay(existing.weightLbs)) : "",
	);
	// Kept as it opened: saving a new weight makes it `existing` meanwhile.
	const [title] = useState(existing ? "Edit Weight" : "Log Weight");
	// Saves as you go: on leaving the field, and on Done or closing.
	const [kept, setKept] = useState(null);
	const typo =
		weight === kept ? null : weighInTypo(Number(weight), weights, date, unit);
	const { flush, close, error, held } = useAutoSave({
		values: weight,
		hold: Boolean(typo),
		ready: Number(weight) > 0,
		save: async () => {
			await api.post("/weight", {
				logDate: date,
				weightLbs: fromDisplay(weight, existing ? [existing.weightLbs] : []),
			});
			tapSuccess();
			onSaved();
		},
		onClose,
	});

	return (
		<Modal title={title} onClose={close} form={{ done: true }}>
			<form
				className="modal-form"
				onBlur={flush}
				onSubmit={(e) => {
					e.preventDefault();
					close();
				}}
			>
				{error && <div className="modal-error">{error}</div>}
				{held && (
					<TypoCheck
						typo={typo}
						unit={unit}
						usualLabel="Your last weigh-in was"
						onUse={(fix) => setWeight(String(fix))}
						onKeep={() => setKept(weight)}
					/>
				)}
				<div className="sheet-group">
					<SheetField
						label="Weight"
						autoFocus
						type="number"
						inputMode="decimal"
						step="any"
						min="0"
						placeholder="0"
						unit={unit}
						value={weight}
						onChange={(e) => setWeight(e.target.value)}
					/>
				</div>
			</form>
		</Modal>
	);
}
