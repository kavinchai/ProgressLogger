import { useState } from "react";
import api from "../api";
import { tapSuccess } from "../native/haptics";
import useAutoSave from "../hooks/useAutoSave";
import Modal from "./Modal";
import SheetField from "./SheetField";
import { localDateStr } from "../utils/date";
import useWeightUnit from "../hooks/useWeightUnit";

export default function WeightModal({
	prefillDate,
	existing,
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
	const { flush, close, error } = useAutoSave({
		values: weight,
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
				<div className="sheet-group">
					<SheetField
						label="Weight"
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
