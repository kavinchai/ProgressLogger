import { useState } from "react";
import useAuthStore from "../store/authStore";
import useWeightUnit from "../hooks/useWeightUnit";
import { needsGoals, suggestGoals } from "../utils/goals";
import { readString, writeString } from "../utils/storage";
import { bodyWeightOn } from "../utils/workout";
import { SegmentedControl } from "./ios/Ios";
import Modal from "./Modal";
import SheetField from "./SheetField";
import "./GoalsSetup.css";

const AIMS = [
	{ value: "lose", label: "Lose" },
	{ value: "maintain", label: "Maintain" },
	{ value: "gain", label: "Gain" },
];

/**
 * "Set Your Goals" on Today, for a new account still on the starting goals.
 * Goes away for good once goals are saved or Not Now is tapped.
 */
export default function GoalsSetup({
	profile,
	today,
	workouts,
	nutrition,
	weights,
}) {
	const username = useAuthStore((s) => s.username);
	const key = `goals.setup:${username}`;
	const [done, setDone] = useState(() => readString(key) === "done");
	const [open, setOpen] = useState(false);
	const { goals } = profile;

	function finish() {
		writeString(key, "done");
		setDone(true);
	}

	if (done || !needsGoals({ goals, today, workouts, nutrition })) return null;
	return (
		<div className="goals-setup">
			<b>Set Your Goals</b>
			<p>
				Everyone starts with the same calories and protein. Get ones that fit
				you.
			</p>
			<div className="goals-setup-actions">
				<button
					type="button"
					className="btn btn-primary"
					onClick={() => setOpen(true)}
				>
					Set Goals
				</button>
				<button type="button" className="btn btn-ghost" onClick={finish}>
					Not Now
				</button>
			</div>
			{open && (
				<GoalsSetupSheet
					profile={profile}
					weightLbs={bodyWeightOn(weights, today)?.weightLbs}
					onClose={() => setOpen(false)}
					onSaved={finish}
				/>
			)}
		</div>
	);
}

function GoalsSetupSheet({ profile, weightLbs, onClose, onSaved }) {
	const { goals, error, saving, saveGoals } = profile;
	const { unit, toDisplay, fromDisplay } = useWeightUnit();
	const [weight, setWeight] = useState(
		weightLbs == null ? "" : String(toDisplay(weightLbs)),
	);
	const [aim, setAim] = useState("maintain");
	// Suggestions typed over; a new weight or aim suggests afresh.
	const [edited, setEdited] = useState({});
	const lbs = fromDisplay(weight);
	const form = lbs > 0 ? { ...suggestGoals(lbs, aim), ...edited } : null;
	const ready = form && Object.values(form).every((v) => parseInt(v, 10) >= 1);

	async function submit(e) {
		e.preventDefault();
		if (!ready || saving) return;
		try {
			await saveGoals({
				...goals,
				...Object.fromEntries(
					Object.entries(form).map(([k, v]) => [k, parseInt(v, 10)]),
				),
			});
			onSaved();
		} catch {
			// `error` says why; the sheet stays open.
		}
	}

	const field = (name, label, fieldUnit) => (
		<SheetField
			label={label}
			type="number"
			inputMode="numeric"
			min="1"
			unit={fieldUnit}
			value={form[name]}
			onChange={(e) =>
				setEdited((prev) => ({ ...prev, [name]: e.target.value }))
			}
		/>
	);
	return (
		<Modal
			title="Set Your Goals"
			onClose={onClose}
			form={{ id: "goals-setup", saving, disabled: !ready }}
		>
			<form id="goals-setup" className="modal-form" onSubmit={submit}>
				{error && <div className="modal-error">{error}</div>}
				<div className="sheet-group">
					<SheetField
						label="Body Weight"
						type="number"
						inputMode="decimal"
						step="any"
						min="0"
						placeholder="0"
						unit={unit}
						value={weight}
						onChange={(e) => {
							setWeight(e.target.value);
							setEdited({});
						}}
					/>
				</div>
				<SegmentedControl
					label="Goal"
					options={AIMS}
					value={aim}
					onChange={(value) => {
						setAim(value);
						setEdited({});
					}}
				/>
				{form ? (
					<>
						<div className="sheet-group">
							{field("calorieTargetTraining", "Training Day", "kcal")}
							{field("calorieTargetRest", "Rest Day", "kcal")}
							{field("proteinTarget", "Daily Protein", "g")}
						</div>
						<p className="sheet-footnote">
							A rough estimate for someone who trains regularly. Change any of
							them now, or later in Settings.
						</p>
					</>
				) : (
					<p className="sheet-footnote">
						Enter your weight to see suggested goals.
					</p>
				)}
			</form>
		</Modal>
	);
}
