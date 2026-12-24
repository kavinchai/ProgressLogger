import { useState } from "react";
import api from "../api";
import { tapSuccess } from "../native/haptics";
import useAutoSave from "../hooks/useAutoSave";
import Modal from "./Modal";
import SheetField from "./SheetField";
import { localDateStr } from "../utils/date";

export default function StepsModal({
	prefillDate,
	existing,
	onClose,
	onSaved,
}) {
	const date = existing?.logDate ?? prefillDate ?? localDateStr(new Date());
	const [steps, setSteps] = useState(
		existing?.steps != null ? String(existing.steps) : "",
	);
	// Kept as it opened: saving new steps makes them `existing` meanwhile.
	const [title] = useState(existing ? "Edit Steps" : "Log Steps");
	// Saves as you go: on leaving the field, and on Done or closing.
	const { flush, close, error } = useAutoSave({
		values: steps,
		ready: parseInt(steps, 10) >= 0,
		save: async () => {
			await api.post("/steps", { logDate: date, steps: parseInt(steps, 10) });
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
						label="Steps"
						autoFocus
						type="number"
						inputMode="numeric"
						min="0"
						placeholder="0"
						unit="steps"
						value={steps}
						onChange={(e) => setSteps(e.target.value)}
					/>
				</div>
			</form>
		</Modal>
	);
}
