// The Goals forms: calorie & protein targets, and the daily steps goal.
// They save as you go (useAutoSave): on leaving a field, and on Done.
// On phones each is a Done sheet like the other edit sheets.
import { useRef, useState } from "react";
import useAutoSave from "../../hooks/useAutoSave";
import useMediaQuery, { MOBILE_QUERY } from "../../hooks/useMediaQuery";
import Modal from "../Modal";
import SheetField from "../SheetField";
import { Field } from "./SettingsParts";

export const DEFAULT_STEPS_GOAL = 10000;

const valid = (v) => parseInt(v, 10) >= 1;

/**
 * Auto-save for a goals form. Done closes it, with "Saved!" on the row when
 * something was saved while it was open.
 */
function useGoalsAutoSave({ values, ready, save, onSaved, onCancel }) {
	const savedAny = useRef(false);
	return useAutoSave({
		values,
		ready,
		save: async () => {
			await save();
			savedAny.current = true;
		},
		onClose: () => (savedAny.current ? onSaved() : onCancel()),
	});
}

// The one button under a goals form: Done (it's saved as you go).
function DoneButton() {
	return (
		<div className="settings-actions">
			<button className="btn btn-primary" type="submit">
				Done
			</button>
		</div>
	);
}

// On phones: a Done sheet of grouped rows. Closing it any way saves.
function GoalsSheet({ title, flush, close, error, children }) {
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
				{children}
			</form>
		</Modal>
	);
}

const HINT =
	"Today uses the training or rest target based on the day type you pick.";

export function GoalsForm({ goals, error, saveGoals, onSaved, onCancel }) {
	const isMobile = useMediaQuery(MOBILE_QUERY);
	const [form, setForm] = useState(() => ({
		calorieTargetTraining: String(goals.calorieTargetTraining ?? ""),
		calorieTargetRest: String(goals.calorieTargetRest ?? ""),
		proteinTarget: String(goals.proteinTarget ?? ""),
	}));
	const { flush, close } = useGoalsAutoSave({
		values: form,
		ready: Object.values(form).every(valid),
		save: () =>
			saveGoals({
				calorieTargetTraining: parseInt(form.calorieTargetTraining, 10),
				calorieTargetRest: parseInt(form.calorieTargetRest, 10),
				proteinTarget: parseInt(form.proteinTarget, 10),
			}),
		onSaved,
		onCancel,
	});

	const field = (name, label) => (
		<SheetField
			label={label}
			type="number"
			inputMode="numeric"
			min="1"
			unit={name === "proteinTarget" ? "g" : "kcal"}
			value={form[name]}
			onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
		/>
	);
	if (isMobile)
		return (
			<GoalsSheet
				title="Calorie & Protein"
				flush={flush}
				close={close}
				error={error}
			>
				<div className="sheet-group">
					{field("calorieTargetTraining", "Training Day")}
					{field("calorieTargetRest", "Rest Day")}
				</div>
				<p className="sheet-footnote">{HINT}</p>
				<div className="sheet-group sheet-group--spaced">
					{field("proteinTarget", "Daily Protein")}
				</div>
			</GoalsSheet>
		);

	const input = (name, label, unit) => (
		<Field id={name} label={label}>
			<span className="settings-suffix">
				<input
					id={name}
					name={name}
					type="number"
					min="1"
					className="settings-input"
					value={form[name]}
					onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
				/>
				<span>{unit}</span>
			</span>
		</Field>
	);

	return (
		<form
			className="settings-form"
			onBlur={flush}
			onSubmit={(e) => {
				e.preventDefault();
				close();
			}}
		>
			<div className="settings-fields">
				{input("calorieTargetTraining", "Training day", "kcal")}
				{input("calorieTargetRest", "Rest day", "kcal")}
				{input("proteinTarget", "Daily protein", "g")}
			</div>
			<p className="settings-hint">{HINT}</p>
			{error && <p className="settings-error">{error}</p>}
			<DoneButton />
		</form>
	);
}

export function StepsGoalForm({ goals, error, saveGoals, onSaved, onCancel }) {
	const isMobile = useMediaQuery(MOBILE_QUERY);
	const [value, setValue] = useState(() =>
		String(goals.stepsTarget ?? DEFAULT_STEPS_GOAL),
	);
	const { flush, close } = useGoalsAutoSave({
		values: value,
		ready: valid(value),
		save: () => saveGoals({ ...goals, stepsTarget: parseInt(value, 10) }),
		onSaved,
		onCancel,
	});

	if (isMobile)
		return (
			<GoalsSheet
				title="Daily Steps Goal"
				flush={flush}
				close={close}
				error={error}
			>
				<div className="sheet-group">
					<SheetField
						label="Steps per Day"
						type="number"
						inputMode="numeric"
						min="1"
						unit="steps"
						value={value}
						onChange={(e) => setValue(e.target.value)}
					/>
				</div>
			</GoalsSheet>
		);

	return (
		<form
			className="settings-form"
			onBlur={flush}
			onSubmit={(e) => {
				e.preventDefault();
				close();
			}}
		>
			<div className="settings-fields">
				<Field id="stepsTarget" label="Steps per Day">
					<span className="settings-suffix">
						<input
							id="stepsTarget"
							name="stepsTarget"
							type="number"
							min="1"
							className="settings-input"
							value={value}
							onChange={(e) => setValue(e.target.value)}
						/>
						<span>steps</span>
					</span>
				</Field>
			</div>
			{error && <p className="settings-error">{error}</p>}
			<DoneButton />
		</form>
	);
}
