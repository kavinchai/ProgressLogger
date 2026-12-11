// The Goals forms: calorie & protein targets, and the daily steps goal.
// They save as you go (useAutoSave): on leaving a field, and on Done.
import { useRef, useState } from "react";
import useAutoSave from "../../hooks/useAutoSave";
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

export function GoalsForm({ goals, error, saveGoals, onSaved, onCancel }) {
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
			<p className="settings-hint">
				Today uses the training or rest target based on the day type you pick.
			</p>
			{error && <p className="settings-error">{error}</p>}
			<DoneButton />
		</form>
	);
}

export function StepsGoalForm({ goals, error, saveGoals, onSaved, onCancel }) {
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
