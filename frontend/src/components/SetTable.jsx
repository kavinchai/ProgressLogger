import { useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import api from "../api";
import SwipeRow from "./SwipeRow";
import { SegmentedControl, Switch } from "./ios/Ios";
import useWeightUnit from "../hooks/useWeightUnit";
import { formatDayLabel, localDateStr } from "../utils/date";
import { errorMessage } from "../utils/errors";
import { selectAll } from "../utils/selectAll";
import {
	hasAddedWeight,
	isBodyweightExercise,
	setRows,
} from "../utils/workout";
import {
	KINDS,
	clock,
	digitsToSeconds,
	distanceUnit,
	exerciseKind,
	formatDigits,
	fromMeters,
	isInclineWalk,
	speedOf,
	speedUnit,
	workOutWalk,
} from "../utils/activity";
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

/** "1:00 +25" for a hold, "3 mi · 27:44" for a run. */
function lastActivityLabel(set, toDisplay, dUnit) {
	if (!set) return "—";
	if (set.distanceMeters != null) {
		const d = `${fromMeters(set.distanceMeters, dUnit)} ${dUnit}`;
		return set.durationSeconds == null
			? d
			: `${d} · ${clock(set.durationSeconds)}`;
	}
	const added = Number(set.addedWeightLbs) || 0;
	return `${clock(set.durationSeconds)}${added > 0 ? ` +${toDisplay(added)}` : ""}`;
}

/** "30:00 · 10% · 3.0 mph" for an incline walk, or its distance without a time. */
function lastWalkLabel(set, dUnit) {
	const speed = speedOf(set.distanceMeters, set.durationSeconds, dUnit);
	return [
		set.durationSeconds != null && clock(set.durationSeconds),
		set.inclinePercent != null && `${Number(set.inclinePercent)}%`,
		speed
			? `${speed} ${speedUnit(dUnit)}`
			: set.distanceMeters != null &&
				`${fromMeters(set.distanceMeters, dUnit)} ${dUnit}`,
	]
		.filter(Boolean)
		.join(" · ");
}

/** What "+" adds below each kind's sets. */
const ADD_LABEL = { lift: "+ Set", time: "+ Round", distance: "+ Lap" };

/** The Body Weight / Added Weight row's height (.st-bw-row's min-height). */
const SWITCH_ROW_PX = 46;

/** Keeps `sheet` at least `px` tall (Modal.css), never past its max height. */
function holdHeight(sheet, px) {
	const held = parseFloat(sheet.style.getPropertyValue("--held")) || 0;
	sheet.style.setProperty("--held", `${Math.max(px, held)}px`);
}

/**
 * How tall the sheet is with the keyboard away: the part of the form it makes
 * scroll is added, and the bottom padding, which reaches behind it, left out.
 * Layout height, so a sheet still sliding in isn't measured mid-animation.
 */
function heightOf(sheet) {
	const body = sheet.querySelector(".modal-body");
	const px = (el, side) => parseFloat(getComputedStyle(el)[side]) || 0;
	const form = body.firstElementChild.offsetHeight;
	const shown =
		body.clientHeight - px(body, "paddingTop") - px(body, "paddingBottom");
	return (
		sheet.offsetHeight - px(sheet, "paddingBottom") + Math.max(form - shown, 0)
	);
}

/** The box that makes a set count: reps, a hold's time or a distance. */
const MAIN = { lift: "reps", time: "time", distance: "distance" };

/** Whether `value` in a kind's main box is something to log. */
function filled(kind, value) {
	if (kind === "time") return digitsToSeconds(value) > 0;
	return parseFloat(value) > 0;
}

/** Only digits, so a time types like a timer: "2744" shows 27:44. */
const timeDigits = (v) =>
	String(v).replace(/\D/g, "").replace(/^0+/, "").slice(0, 6);

/** An incline as it's typed: at most one decimal. */
const inclineText = (v) =>
	v
		.replace(",", ".")
		.replace(/[^\d.]/g, "")
		.match(/^\d{0,3}(\.\d?)?/)[0];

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
 * An incline walk reads like the treadmill: Time · Incline · Speed · distance,
 * with the distance worked out (or the speed, once a distance is typed).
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
	// The grey box being typed into: it shows empty (last time's number as its
	// hint) until something is typed, and goes back to grey if nothing is.
	const [cleared, setCleared] = useState(null);
	const kind = exerciseKind(exercise, lastSets);
	const dUnit = distanceUnit(exercise.exerciseName, unit);
	const walk = kind === "distance" && isInclineWalk(exercise.exerciseName);
	const addedOn = kind === "time" && hasAddedWeight(exercise, lastSets);
	const bodyweight =
		kind === "lift" && isBodyweightExercise(exercise, lastSets);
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
		let own = {};
		if (typedAny(row.set)) own = {};
		else if (kind !== "lift")
			own = Object.fromEntries(
				Object.entries(row.value).map(([k, v]) => [k, String(v ?? "")]),
			);
		else
			own = {
				weightLbs: String(row.value.weightLbs ?? ""),
				reps: String(row.value.reps ?? ""),
				...(bodyweight && { added: String(row.value.added ?? "") }),
			};
		patchSet(i, { ...own, ...patch });
	}

	/** Type `value` into `field` of set `i`. A set counts (ticks) once it has reps (a time, a distance). */
	function typeInto(i, field, value) {
		if (walk) {
			const patch = {
				[field]: value,
				...(field === "speed" && { distance: "" }),
				...(field === "distance" && { speed: "" }),
			};
			const { meters } = workOutWalk(
				{ ...walkBoxes(rows[i]), ...patch },
				dUnit,
			);
			editSet(i, { ...patch, done: meters > 0 });
			return;
		}
		const main = MAIN[kind];
		const v = field === main ? value : shown(rows[i], main);
		editSet(i, { [field]: value, done: filled(kind, v) });
	}

	/** An incline walk's own numbers once it has any, else last time's. */
	const walkBoxes = (row) => (typedAny(row.set) ? row.set : row.value);

	/** What a box shows: the set's own number once it has any, else last time's. */
	function shown(row, field) {
		if (walk && (field === "speed" || field === "distance"))
			return workOutWalk(walkBoxes(row), dUnit)[field];
		return typedAny(row.set) ? row.set[field] : row.value[field];
	}

	/** Value, hint and handlers for the `field` box of row `i`. */
	function cellProps(i, row, field) {
		const key = `${i}:${field}`;
		const empty = cleared === key;
		const isTime = field === "time";
		const show = isTime ? formatDigits : (v) => v;
		return {
			value: empty ? "" : show(shown(row, field) ?? ""),
			placeholder:
				show((empty ? shown(row, field) : row.ghost?.[field]) ?? "") ||
				(isTime ? "0:00" : "0"),
			onFocus: (e) =>
				row.ticked ? selectAll(e.currentTarget) : setCleared(key),
			onBlur: () => setCleared(null),
			onChange: (e) => {
				setCleared(null);
				const clean = { time: timeDigits, incline: inclineText }[field];
				typeInto(i, field, clean ? clean(e.target.value) : e.target.value);
			},
		};
	}

	const tableRef = useRef(null);
	const sheet = () => tableRef.current?.closest(".modal-box");

	// A run has no Body Weight or Added Weight row: its sheet keeps that row's
	// space, so it's no shorter than a lift's or a hold's.
	useLayoutEffect(() => {
		const box = sheet();
		if (kind !== "distance" || !box) return;
		const held = box.style.getPropertyValue("--held");
		box.style.removeProperty("--held");
		const natural = heightOf(box);
		box.style.setProperty("--held", held);
		holdHeight(box, natural + SWITCH_ROW_PX);
	}, [kind]);

	/**
	 * Picking what the exercise logs starts its sets over. The sheet keeps its
	 * height, so it doesn't jump as the rows under the sets change.
	 */
	function setKind(next) {
		const box = sheet();
		if (box) holdHeight(box, heightOf(box));
		onChange((prev) => ({ ...prev, kind: next, sets: [blankSet(1)] }));
	}

	function setAddedWeight(on) {
		onChange((prev) => ({ ...prev, addedWeight: on }));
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
		<div
			ref={tableRef}
			className={`st st--${kind}${addedOn ? " st--added" : ""}${walk ? " st--walk" : ""}`}
		>
			<SegmentedControl
				label="Logs"
				options={KINDS.map((k) => ({
					value: k.value,
					label: (
						<>
							<span className="st-kind-name">{k.label}</span>
							<span className="st-kind-unit" aria-hidden="true">
								{{ lift: `${unit} × reps`, time: "m:ss" }[k.value] ??
									`${dUnit} + time`}
							</span>
						</>
					),
				}))}
				value={kind}
				onChange={setKind}
				className="st-kind"
				// Typing the name: the keyboard stays, instead of folding away and
				// moving the sheet under the tap.
				onMouseDown={(e) => {
					if (!tableRef.current.contains(document.activeElement))
						e.preventDefault();
				}}
			/>
			<div className="st-head" aria-hidden="true">
				{/* Runs and holds are rarely more than one or two sets: no number column. */}
				{kind === "lift" && <span>Set</span>}
				{walk ? (
					<>
						<span>Time</span>
						<span>Incline</span>
						<span>{speedUnit(dUnit)}</span>
						<span>{dUnit}</span>
					</>
				) : (
					<span>Last time</span>
				)}
				{kind === "lift" && (
					<>
						<span>{unit}</span>
						<span>Reps</span>
					</>
				)}
				{kind === "time" && <span>Time</span>}
				{addedOn && <span>+{unit}</span>}
				{kind === "distance" && !walk && (
					<>
						<span>{dUnit}</span>
						<span>Time</span>
					</>
				)}
				<span />
			</div>
			{rows.map((row, i) => {
				if (row.removed) return null;
				const n = rows.slice(0, i).filter((r) => !r.removed).length + 1;
				const added = Number(row.value.added) || 0;
				const ghost = row.ticked ? "" : " st-cell--ghost";
				// Nothing to log until the set has reps (a ticked set can be unticked).
				const main = walk
					? workOutWalk(row.value, dUnit).distance
					: row.value[MAIN[kind]];
				const canTick = row.ticked || filled(kind, main);
				const lastWalk =
					walk && lastSets[i] && lastWalkLabel(lastSets[i], dUnit);
				// The box worked out from the others stays grey.
				const workedOut = walkBoxes(row).speed ? "distance" : "speed";
				const timeBox = (
					<input
						className={"st-cell" + ghost}
						type="text"
						inputMode="numeric"
						aria-label={`Set ${n} time`}
						{...cellProps(i, row, "time")}
					/>
				);
				const numberBox = (field) => (
					<input
						className={
							"st-cell" +
							(walk && field === workedOut ? " st-cell--ghost" : ghost)
						}
						type="number"
						inputMode="decimal"
						step="any"
						min="0"
						aria-label={`Set ${n} ${field}`}
						{...cellProps(i, row, field)}
					/>
				);
				return (
					<div key={i}>
						<SwipeRow
							label={`Set ${n}`}
							onDelete={() => patchSet(i, { removed: true })}
							className="st-swipe"
						>
							<div className={"st-row" + (row.ticked ? " st-row--done" : "")}>
								{kind === "lift" && <span className="st-num">{n}</span>}
								{!walk && (
									<span className="st-last">
										{kind === "lift"
											? lastLabel(lastSets[i], toDisplay)
											: lastActivityLabel(lastSets[i], toDisplay, dUnit)}
									</span>
								)}
								{walk && (
									<>
										{timeBox}
										<InclineInput
											className={"st-cell" + ghost}
											aria-label={`Set ${n} incline`}
											{...cellProps(i, row, "incline")}
										/>
										{numberBox("speed")}
										{numberBox("distance")}
									</>
								)}
								{kind === "time" && timeBox}
								{addedOn && (
									<input
										className={"st-cell" + ghost}
										type="number"
										inputMode="decimal"
										step="any"
										min="0"
										aria-label={`Set ${n} added weight`}
										{...cellProps(i, row, "added")}
									/>
								)}
								{kind === "distance" && !walk && (
									<>
										{numberBox("distance")}
										{timeBox}
									</>
								)}
								{kind !== "lift" ? null : bodyweight ? (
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
										step="any"
										min="0"
										aria-label={`Set ${n} weight`}
										{...cellProps(i, row, "weightLbs")}
									/>
								)}
								{kind === "lift" && (
									<input
										className={"st-cell" + ghost}
										type="number"
										inputMode="numeric"
										min="0"
										aria-label={`Set ${n} reps`}
										{...cellProps(i, row, "reps")}
									/>
								)}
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
							{lastWalk && (
								<div className="st-walk-last">Last time: {lastWalk}</div>
							)}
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
			{kind === "time" && (
				<div className="st-bw-row">
					<span className="st-bw-line">Added Weight</span>
					<Switch
						checked={addedOn}
						onChange={setAddedWeight}
						label="Added Weight"
					/>
				</div>
			)}
			{kind === "lift" && (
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
			)}
			<button type="button" className="btn btn-sm wbm-add-set" onClick={addSet}>
				{ADD_LABEL[kind]}
			</button>
		</div>
	);
}

function typedAny(set) {
	return [
		set.reps,
		set.weightLbs,
		set.added,
		set.time,
		set.distance,
		set.speed,
		set.incline,
	].some((v) => v != null && v !== "");
}

/** The incline box: "12%", or just the number while it's being typed. */
function InclineInput({
	value,
	placeholder,
	onFocus,
	onBlur,
	onChange,
	...rest
}) {
	const [typing, setTyping] = useState(false);
	const ref = useRef(null);
	// Dropping the % loses the selection, so typing would add to the old number.
	useLayoutEffect(() => {
		if (typing) selectAll(ref.current);
	}, [typing]);
	const percent = (v) => (v && !typing ? `${v}%` : v);
	return (
		<input
			ref={ref}
			type="text"
			inputMode="decimal"
			value={percent(value)}
			placeholder={percent(placeholder)}
			onFocus={(e) => {
				setTyping(true);
				onFocus(e);
			}}
			onBlur={() => {
				setTyping(false);
				onBlur();
			}}
			onChange={onChange}
			{...rest}
		/>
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
						step="any"
						min="0"
						aria-label="Extra weight"
						value={extra}
						onFocus={(e) => selectAll(e.currentTarget)}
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
					step="any"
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
