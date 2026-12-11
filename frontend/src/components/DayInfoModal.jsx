import { useState } from "react";
import api from "../api";
import Modal from "./Modal";
import useAutoSave from "../hooks/useAutoSave";

export default function DayInfoModal({
	prefillDate,
	existing,
	onClose,
	onSaved,
}) {
	const [type, setType] = useState(existing?.dayType ?? "training");
	// Saves as you go: on leaving the picker, and on Done or closing.
	const { flush, close, error } = useAutoSave({
		values: type,
		ready: true,
		save: async () => {
			await api.post("/nutrition", {
				logDate: existing?.logDate ?? prefillDate,
				dayType: type,
			});
			onSaved();
		},
		onClose,
	});

	return (
		<Modal title="Day Info" onClose={close} form={{ done: true }}>
			<form
				className="modal-form"
				onBlur={flush}
				onSubmit={(e) => {
					e.preventDefault();
					close();
				}}
			>
				{error && <div className="modal-error">{error}</div>}
				<div className="modal-field">
					<label className="modal-label" htmlFor="day-info-type">
						Day Type
					</label>
					<select
						id="day-info-type"
						className="modal-input"
						value={type}
						onChange={(e) => setType(e.target.value)}
					>
						<option value="training">Training</option>
						<option value="rest">Rest</option>
					</select>
				</div>
			</form>
		</Modal>
	);
}
