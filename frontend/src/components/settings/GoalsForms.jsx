// The Goals forms: calorie & protein targets, and the daily steps goal.
import { useState } from "react";
import { Field, FormActions } from "./SettingsParts";

export const DEFAULT_STEPS_GOAL = 10000;

export function GoalsForm({
	goals,
	saving,
	error,
	saveGoals,
	onSaved,
	onCancel,
}) {
	const initial = {
		calorieTargetTraining: String(goals.calorieTargetTraining ?? ""),
		calorieTargetRest: String(goals.calorieTargetRest ?? ""),
		proteinTarget: String(goals.proteinTarget ?? ""),
	};
	const [form, setForm] = useState(initial);
	const dirty = Object.keys(initial).some((k) => form[k] !== initial[k]);

	async function handleSubmit(e) {
		e.preventDefault();
		if (saving) return;
		try {
			await saveGoals({
				calorieTargetTraining: parseInt(form.calorieTargetTraining, 10),
				calorieTargetRest: parseInt(form.calorieTargetRest, 10),
				proteinTarget: parseInt(form.proteinTarget, 10),
			});
			onSaved();
		} catch {
			/* error shown via hook */
		}
	}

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
					required
				/>
				<span>{unit}</span>
			</span>
		</Field>
	);

	return (
		<form className="settings-form" onSubmit={handleSubmit}>
			<div className="settings-fields">
				{input("calorieTargetTraining", "Training day", "kcal")}
				{input("calorieTargetRest", "Rest day", "kcal")}
				{input("proteinTarget", "Daily protein", "g")}
			</div>
			<p className="settings-hint">
				Today uses the training or rest target based on the day type you pick.
			</p>
			{error && <p className="settings-error">{error}</p>}
			<FormActions
				submitLabel="Save Goals"
				busy={saving}
				disabled={!dirty}
				onCancel={onCancel}
			>
				{dirty && <span className="settings-dirty">● Unsaved changes</span>}
			</FormActions>
		</form>
	);
}

export function StepsGoalForm({
	goals,
	saving,
	error,
	saveGoals,
	onSaved,
	onCancel,
}) {
	const initial = String(goals.stepsTarget ?? DEFAULT_STEPS_GOAL);
	const [value, setValue] = useState(initial);
	const dirty = value !== initial;

	async function handleSubmit(e) {
		e.preventDefault();
		if (saving) return;
		try {
			await saveGoals({ ...goals, stepsTarget: parseInt(value, 10) });
			onSaved();
		} catch {
			/* error shown via hook */
		}
	}

	return (
		<form className="settings-form" onSubmit={handleSubmit}>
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
							required
						/>
						<span>steps</span>
					</span>
				</Field>
			</div>
			{error && <p className="settings-error">{error}</p>}
			<FormActions
				submitLabel="Save Steps Goal"
				busy={saving}
				disabled={!dirty}
				onCancel={onCancel}
			>
				{dirty && <span className="settings-dirty">● Unsaved changes</span>}
			</FormActions>
		</form>
	);
}
