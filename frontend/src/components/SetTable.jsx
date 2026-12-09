import { useState } from "react";
import { Check } from "lucide-react";
import api from "../api";
import useWeightUnit from "../hooks/useWeightUnit";
import { formatDayLabel, localDateStr } from "../utils/date";
import { errorMessage } from "../utils/errors";
import { isBodyweightExercise, setRows } from "../utils/workout";
import "./SetTable.css";

const round1 = (n) => Math.round(n * 10) / 10;
const blankSet = (n) => ({ setNumber: n, reps: "", weightLbs: "" });

/** "185 × 5", "BW × 8" or "BW+25 × 8" for one of last time's sets. */
function lastLabel(set, toDisplay) {
	if (!set) return "—";
	if (!set.bodyweight)
		return `${toDisplay(Number(set.weightLbs))} × ${set.reps}`;
	const added = Number(set.addedWeightLbs) || 0;
	return `${added > 0 ? `BW+${toDisplay(added)}` : "BW"} × ${set.reps}`;
}

function loggedLabel(logDate) {
	if (logDate === localDateStr(new Date())) return "logged today";
	return `logged ${formatDayLabel(logDate).split(", ")[1]}`;
}

/**
 * One exercise's sets as option A: Set · Last time · weight · Reps · ✓.
 * Each set starts with last time's numbers in grey; ✓ logs it as is, typing a
 * number logs it with that number. Only ticked sets are saved. A bodyweight
 * exercise fills the weight box with `bodyWeight` (the weigh-in for `date`).
 */
export default function SetTable({
	exercise,
	onChange,
	lastSets = [],
	bodyWeight,
	date,
	onWeightLogged,
}) {
	const { unit, toDisplay, fromDisplay } = useWeightUnit();
	const [menuFor, setMenuFor] = useState(null);
	const bodyweight = isBodyweightExercise(exercise, lastSets);
	const rows = setRows(exercise, lastSets, unit);
	const bwShown = bodyWeight ? round1(toDisplay(bodyWeight.weightLbs)) : null;
	// A new exercise (never done, no weight typed) can be made bodyweight from
	// a button under set 1. It doesn't follow focus: a button that vanished on
	// blur would shift the sheet, and a tap on Save would miss.
	const offerBodyweight =
		!bodyweight &&
		bwShown != null &&
		lastSets.length === 0 &&
		!exercise.sets.some((s) => String(s.weightLbs ?? "") !== "");

	/** Change set `i`, filling in blank sets up to it. */
	function patchSet(i, patch) {
		onChange((prev) => {
			const sets = [...prev.sets];
			for (let n = sets.length; n <= i; n++) sets.push(blankSet(n + 1));
			sets[i] = { ...sets[i], ...patch };
			return { ...prev, sets };
		});
	}

	function setBodyweight(on) {
		onChange((prev) => ({ ...prev, bodyweight: on }));
	}

	function addSet() {
		onChange((prev) => {
			const sets = [...prev.sets];
			for (let n = sets.length; n <= rows.length; n++)
				sets.push(blankSet(n + 1));
			return { ...prev, sets };
		});
	}

	return (
		<div className="st">
			{bodyweight && (
				<BodyWeightLine
					bodyWeight={bodyWeight}
					shown={bwShown}
					unit={unit}
					date={date}
					fromDisplay={fromDisplay}
					onWeightLogged={onWeightLogged}
				/>
			)}
			<div className="st-head" aria-hidden="true">
				<span>Set</span>
				<span>Last time</span>
				<span>{unit}</span>
				<span>Reps</span>
				<span />
			</div>
			{rows.map((row, i) => {
				const n = i + 1;
				const added = Number(row.value.added) || 0;
				return (
					<div key={i}>
						<div className={"st-row" + (row.ticked ? " st-row--done" : "")}>
							<span className="st-num">{n}</span>
							<span className="st-last">
								{lastLabel(lastSets[i], toDisplay)}
							</span>
							{bodyweight ? (
								<button
									type="button"
									aria-label={`Set ${n} weight`}
									aria-expanded={menuFor === i}
									className={
										"st-cell st-bw" +
										(typedAny(row.set) || row.set.done ? "" : " st-cell--ghost")
									}
									onClick={() => setMenuFor(menuFor === i ? null : i)}
								>
									{bwShown == null ? (
										<span className="st-bw-tag st-bw-tag--alone">
											{added > 0 ? `BW+${added}` : "BW"}
										</span>
									) : (
										<>
											<span>{round1(bwShown + added)}</span>
											<span className="st-bw-tag">
												{added > 0 ? `BW+${added}` : "BW"}
											</span>
										</>
									)}
								</button>
							) : (
								<input
									className="st-cell"
									type="number"
									inputMode="decimal"
									step="0.5"
									min="0"
									aria-label={`Set ${n} weight`}
									placeholder={row.ghost?.weightLbs || "0"}
									value={row.set.weightLbs}
									onChange={(e) =>
										patchSet(i, { weightLbs: e.target.value, done: true })
									}
								/>
							)}
							<input
								className="st-cell"
								type="number"
								inputMode="numeric"
								min="0"
								aria-label={`Set ${n} reps`}
								placeholder={row.ghost?.reps || "0"}
								value={row.set.reps}
								onChange={(e) =>
									patchSet(i, { reps: e.target.value, done: true })
								}
							/>
							<button
								type="button"
								className="st-check"
								aria-label={`Log set ${n}`}
								aria-pressed={row.ticked}
								onClick={() => patchSet(i, { done: !row.ticked })}
							>
								<Check size={16} strokeWidth={3} aria-hidden="true" />
							</button>
						</div>
						{offerBodyweight && i === 0 && (
							<button
								type="button"
								className="st-use-bw"
								onClick={() => setBodyweight(true)}
							>
								Use body weight ({bwShown} {unit})
							</button>
						)}
						{bodyweight && menuFor === i && (
							<BodyWeightMenu
								n={n}
								bwShown={bwShown}
								bodyWeight={bodyWeight}
								unit={unit}
								added={row.set.added ?? ""}
								onPlain={() => {
									patchSet(i, { added: "0", done: true });
									setMenuFor(null);
								}}
								onExtra={(v) => patchSet(i, { added: v, done: true })}
								onRegular={() => {
									setBodyweight(false);
									setMenuFor(null);
								}}
								onDone={() => setMenuFor(null)}
							/>
						)}
					</div>
				);
			})}
			<button type="button" className="btn btn-sm wbm-add-set" onClick={addSet}>
				+ Set
			</button>
		</div>
	);
}

function typedAny(set) {
	return [set.reps, set.weightLbs, set.added].some(
		(v) => v != null && v !== "",
	);
}

function BodyWeightMenu({
	n,
	bwShown,
	bodyWeight,
	unit,
	added,
	onPlain,
	onExtra,
	onRegular,
	onDone,
}) {
	const extra = added === "0" ? "" : added;
	return (
		<div className="st-menu" role="group" aria-label={`Set ${n} weight`}>
			<button type="button" className="st-menu-row" onClick={onPlain}>
				<span>Body weight</span>
				<small>
					{bodyWeight
						? `${bwShown} ${unit} · ${loggedLabel(bodyWeight.logDate)}`
						: "no weigh-in yet"}
				</small>
			</button>
			<label className="st-menu-row st-menu-extra">
				<span>Body weight + extra</span>
				<span className="st-menu-extra-input">
					+
					<input
						className="st-cell"
						type="number"
						inputMode="decimal"
						step="0.5"
						min="0"
						aria-label="Extra weight"
						value={extra}
						onChange={(e) => onExtra(e.target.value)}
					/>
					{unit}
				</span>
			</label>
			<button type="button" className="st-menu-row" onClick={onRegular}>
				<span>Regular weight</span>
				<small>machine, assisted, dumbbell…</small>
			</button>
			<button type="button" className="st-menu-done" onClick={onDone}>
				Done
			</button>
		</div>
	);
}

/** "Body weight 172 lbs · logged today", or a way to log one when there's none. */
function BodyWeightLine({
	bodyWeight,
	shown,
	unit,
	date,
	fromDisplay,
	onWeightLogged,
}) {
	const [open, setOpen] = useState(false);
	const [value, setValue] = useState("");
	const [saving, setSaving] = useState(false);
	const [err, setErr] = useState("");

	if (bodyWeight) {
		return (
			<div className="st-bw-line">
				Body weight{" "}
				<b>
					{shown} {unit}
				</b>{" "}
				· {loggedLabel(bodyWeight.logDate)}
			</div>
		);
	}

	async function save() {
		if (saving || !value) return;
		setSaving(true);
		setErr("");
		try {
			await api.post("/weight", {
				logDate: date,
				weightLbs: fromDisplay(value),
			});
			setOpen(false);
			onWeightLogged?.();
		} catch (ex) {
			setErr(errorMessage(ex, "Couldn't save your weight."));
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="st-bw-line">
			No body weight yet ·{" "}
			{open ? (
				<span className="st-bw-log">
					<input
						className="st-cell"
						type="number"
						inputMode="decimal"
						step="0.1"
						min="0"
						aria-label="Body weight"
						value={value}
						onChange={(e) => setValue(e.target.value)}
					/>
					{unit}
					<button
						type="button"
						className="btn btn-sm btn-primary"
						onClick={save}
						disabled={saving}
					>
						Save weight
					</button>
					{err && <span className="st-bw-err">{err}</span>}
				</span>
			) : (
				<button type="button" className="st-link" onClick={() => setOpen(true)}>
					Log your weight
				</button>
			)}
		</div>
	);
}
