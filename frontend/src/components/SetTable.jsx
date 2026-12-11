import { useState } from "react";
import { Check } from "lucide-react";
import api from "../api";
import SwipeRow from "./SwipeRow";
import { Switch } from "./ios/Ios";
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
 * Each set starts with last time's numbers in its boxes, grey until ticked; ✓
 * logs it as is, editing a number logs it with that number. Swipe a set left
 * (••• on the website) to delete it. Only ticked sets are saved. A bodyweight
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

	/** Change set `i`, filling in blank sets up to it. */
	function patchSet(i, patch) {
		onChange((prev) => {
			const sets = [...prev.sets];
			for (let n = sets.length; n <= i; n++) sets.push(blankSet(n + 1));
			sets[i] = { ...sets[i], ...patch };
			return { ...prev, sets };
		});
	}

	/** Change set `i`, first copying in the numbers it shows if it has none. */
	function editSet(i, patch) {
		const row = rows[i];
		const own = typedAny(row.set)
			? {}
			: {
					weightLbs: String(row.value.weightLbs ?? ""),
					reps: String(row.value.reps ?? ""),
					...(bodyweight && { added: String(row.value.added ?? "") }),
				};
		patchSet(i, { ...own, ...patch });
	}

	/** Type `value` into `field` of set `i`. A set counts (ticks) once it has reps. */
	function typeInto(i, field, value) {
		const reps = field === "reps" ? value : shown(rows[i], "reps");
		editSet(i, { [field]: value, done: Number(reps) > 0 });
	}

	/** What a box shows: the set's own number once it has any, else last time's. */
	const shown = (row, field) =>
		typedAny(row.set) ? row.set[field] : row.value[field];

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
			<div className="st-head" aria-hidden="true">
				<span>Set</span>
				<span>Last time</span>
				<span>{unit}</span>
				<span>Reps</span>
				<span />
			</div>
			{rows.map((row, i) => {
				if (row.removed) return null;
				const n = rows.slice(0, i).filter((r) => !r.removed).length + 1;
				const added = Number(row.value.added) || 0;
				const ghost = row.ticked ? "" : " st-cell--ghost";
				// Nothing to log until the set has reps (a ticked set can be unticked).
				const canTick = row.ticked || Number(row.value.reps) > 0;
				return (
					<div key={i}>
						<SwipeRow
							label={`Set ${n}`}
							onDelete={() => patchSet(i, { removed: true })}
							className="st-swipe"
						>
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
										className={"st-cell st-bw" + ghost}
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
										className={"st-cell" + ghost}
										type="number"
										inputMode="decimal"
										step="0.5"
										min="0"
										aria-label={`Set ${n} weight`}
										placeholder={row.ghost?.weightLbs || "0"}
										value={shown(row, "weightLbs")}
										onChange={(e) => typeInto(i, "weightLbs", e.target.value)}
									/>
								)}
								<input
									className={"st-cell" + ghost}
									type="number"
									inputMode="numeric"
									min="0"
									aria-label={`Set ${n} reps`}
									placeholder={row.ghost?.reps || "0"}
									value={shown(row, "reps")}
									onChange={(e) => typeInto(i, "reps", e.target.value)}
								/>
								<button
									type="button"
									className="st-check"
									aria-label={`Log set ${n}`}
									aria-pressed={row.ticked}
									aria-disabled={canTick ? undefined : "true"}
									onClick={() => canTick && editSet(i, { done: !row.ticked })}
								>
									<Check size={15} strokeWidth={3} aria-hidden="true" />
								</button>
							</div>
						</SwipeRow>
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
								onDone={() => setMenuFor(null)}
							/>
						)}
					</div>
				);
			})}
			<BodyWeightLine
				on={bodyweight}
				onToggle={setBodyweight}
				bodyWeight={bodyWeight}
				shown={bwShown}
				unit={unit}
				date={date}
				fromDisplay={fromDisplay}
				onWeightLogged={onWeightLogged}
			/>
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
	onDone,
}) {
	const extra = added === "0" ? "" : added;
	return (
		<div className="st-menu" role="group" aria-label={`Set ${n} weight`}>
			<button type="button" className="st-menu-row" onClick={onPlain}>
				<span>Body Weight</span>
				<small>
					{bodyWeight
						? `${bwShown} ${unit} · ${loggedLabel(bodyWeight.logDate)}`
						: "no weigh-in yet"}
				</small>
			</button>
			<label className="st-menu-row st-menu-extra">
				<span>Body Weight + Extra</span>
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

			<button type="button" className="st-menu-done" onClick={onDone}>
				Done
			</button>
		</div>
	);
}

/**
 * The "Body Weight" switch row at the foot of the sets, iOS style. On, it says
 * which weigh-in fills the BW boxes ("172 lbs · logged today"), or offers to
 * log one when there's none.
 */
function BodyWeightLine({
	on,
	onToggle,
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

	let detail = null;
	if (on && bodyWeight) {
		detail = (
			<>
				<b>
					{shown} {unit}
				</b>{" "}
				· {loggedLabel(bodyWeight.logDate)}
			</>
		);
	} else if (on && open) {
		detail = (
			<span className="st-bw-log">
				<input
					className="st-cell"
					type="number"
					inputMode="decimal"
					step="0.1"
					min="0"
					aria-label="Body Weight"
					value={value}
					onChange={(e) => setValue(e.target.value)}
					// Tapping out saves, like the sheets.
					onBlur={save}
				/>
				{unit}
				<button
					type="button"
					className="btn btn-sm btn-primary"
					onClick={save}
					disabled={saving}
				>
					Save Weight
				</button>
				{err && <span className="st-bw-err">{err}</span>}
			</span>
		);
	} else if (on) {
		detail = (
			<>
				No weigh-in yet ·{" "}
				<button type="button" className="st-link" onClick={() => setOpen(true)}>
					Log Your Weight
				</button>
			</>
		);
	}

	return (
		<div className="st-bw-row">
			<span className="st-bw-line">
				Body Weight {detail && <small className="st-bw-detail">{detail}</small>}
			</span>
			<Switch checked={on} onChange={onToggle} label="Body weight exercise" />
		</div>
	);
}
