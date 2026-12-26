import { useState, useEffect, useReducer } from "react";
import { Dumbbell, Pencil, Route, Timer, X } from "lucide-react";
import useFetch from "../hooks/useFetch";
import {
	fetchMatches,
	keepName,
	suggestionFor as closeSuggestion,
	usageLabel,
} from "../utils/exerciseMatches";
import SetTable from "./SetTable";
import useWeightUnit from "../hooks/useWeightUnit";
import {
	clock,
	distanceUnit,
	exerciseKind,
	fromMeters,
	isInclineWalk,
	kindOfSets,
	secondsToDigits,
	splitActivityName,
} from "../utils/activity";

const MATCH_DELAY_MS = 250;
const KIND_ICON = { lift: Dumbbell, time: Timer, distance: Route };

/** Existing-lift matches for each typed name, looked up shortly after typing stops. */
function useNameMatches(exercises) {
	const [matches, setMatches] = useState({});
	const namesKey = [
		...new Set(exercises.map((ex) => ex.exerciseName.trim()).filter(Boolean)),
	].join("\n");

	useEffect(() => {
		if (!namesKey) return undefined;
		const timer = setTimeout(() => {
			for (const name of namesKey.split("\n")) {
				fetchMatches(name).then((result) =>
					setMatches((prev) =>
						prev[name] === result ? prev : { ...prev, [name]: result },
					),
				);
			}
		}, MATCH_DELAY_MS);
		return () => clearTimeout(timer);
	}, [namesKey]);

	return (name) => matches[name.trim()];
}

/**
 * The exercises being logged. `lastSetsFor(name)` gives last time's sets for an
 * exercise; `sessionsWith(name)` how many of your workouts have it; `bodyWeight`
 * is the weigh-in for `date` (or null). `before` is what to suggest in an empty
 * name field: [[heading, names]]. `onDelete(index)` gives each a ✕.
 */
export default function ExerciseListEditor({
	exercises,
	onChange,
	lastSetsFor = () => [],
	sessionsWith = () => 0,
	before = [],
	bodyWeight = null,
	date,
	onWeightLogged,
	onDelete,
}) {
	const { data: knownNames } = useFetch("/workouts/exercise-names");
	const [suggestionFor, setSuggestionFor] = useState(null);
	const [highlightedIdx, setHighlightedIdx] = useState(-1);
	// Exercises whose name field has been left at least once since editing.
	const [left, setLeft] = useState({});
	// keepName saves to storage, which React doesn't see: re-render so the
	// "Same lift?" suggestion goes away.
	const [, rerender] = useReducer((n) => n + 1, 0);
	const matchesFor = useNameMatches(exercises);

	/**
	 * [heading, matches] groups: "Same lift?" first, then your other names
	 * containing the text. With nothing typed, `before`.
	 */
	function suggestionsFor(value) {
		const named = (names) =>
			names.map((name) => ({ name, yourSessions: sessionsWith(name) }));
		if (!value.trim())
			return before
				.map(([heading, names]) => [heading, named(names)])
				.filter(([, items]) => items.length > 0);
		const found = matchesFor(value);
		const same = found?.same ?? [];
		const maybe = found?.possible ?? [];
		const taken = new Set([...same, ...maybe].map((m) => m.name));
		const lower = value.toLowerCase();
		const also = (Array.isArray(knownNames) ? knownNames : [])
			.filter(
				(n) =>
					n.toLowerCase().includes(lower) &&
					!taken.has(n) &&
					n !== value.trim(),
			)
			.slice(0, 8);
		return [
			["Same lift?", same],
			["Maybe", maybe],
			[same.length + maybe.length > 0 ? "Also used" : null, named(also)],
		].filter(([, items]) => items.length > 0);
	}

	/** "Used 31 times", with what a run or hold logs in front. */
	const usageFor = (match) =>
		usageLabel(match, kindOfSets(lastSetsFor(match.name)) ?? "lift");

	const flatSuggestions = (value) =>
		suggestionsFor(value).flatMap(([, items]) => items.map((m) => m.name));

	function keepTyped(exerciseIndex) {
		keepName(exercises[exerciseIndex].exerciseName);
		rerender();
	}

	function selectSuggestion(exerciseIndex, name) {
		updateExerciseName(exerciseIndex, name);
		setSuggestionFor(null);
		setHighlightedIdx(-1);
	}

	function handleNameKeyDown(e, exerciseIndex) {
		if (suggestionFor !== exerciseIndex) return;
		const filtered = flatSuggestions(exercises[exerciseIndex].exerciseName);
		if (filtered.length === 0) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setHighlightedIdx((i) => Math.min(i + 1, filtered.length - 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setHighlightedIdx((i) => Math.max(i - 1, -1));
		} else if (e.key === "Enter" && highlightedIdx >= 0) {
			e.preventDefault();
			selectSuggestion(exerciseIndex, filtered[highlightedIdx]);
		} else if (e.key === "Escape") {
			setSuggestionFor(null);
		}
	}

	function updateExerciseName(exerciseIndex, val) {
		onChange((prev) =>
			prev.map((ex, i) =>
				i === exerciseIndex ? { ...ex, exerciseName: val } : ex,
			),
		);
	}

	function updateExercise(exerciseIndex, update) {
		onChange((prev) =>
			prev.map((ex, i) => (i === exerciseIndex ? update(ex) : ex)),
		);
	}

	return (
		<>
			{exercises.length > 0 && (
				<div className="wbm-exercises">
					{exercises.map((ex, exerciseIndex) => {
						const kind = exerciseKind(ex, lastSetsFor(ex.exerciseName));
						const KindIcon = KIND_ICON[kind];
						const named = ex.exerciseName.trim();
						// The only one, still blank, has nothing to delete.
						const canDelete = onDelete && (named || exercises.length > 1);
						return (
							<div key={exerciseIndex} className="wbm-exercise-block">
								{/* Tapping anywhere on the band (icon, pencil) edits the name. */}
								<div
									className="wbm-exercise-header"
									onClick={(e) => {
										if (!e.target.closest(".wbm-suggestions, button"))
											e.currentTarget.querySelector("input")?.focus();
									}}
								>
									<KindIcon
										className="wbm-kind-icon"
										size={18}
										aria-hidden="true"
									/>
									<div className="wbm-name-wrapper">
										<input
											className="modal-input wbm-exercise-name"
											type="text"
											placeholder="Exercise name"
											aria-label="Exercise name"
											autoCorrect="off"
											autoCapitalize="words"
											value={ex.exerciseName}
											onChange={(e) => {
												updateExerciseName(exerciseIndex, e.target.value);
												setSuggestionFor(exerciseIndex);
												setHighlightedIdx(-1);
											}}
											onFocus={() => setSuggestionFor(exerciseIndex)}
											onBlur={() => {
												setLeft((prev) => ({ ...prev, [exerciseIndex]: true }));
												setTimeout(
													() =>
														setSuggestionFor((open) =>
															open === exerciseIndex ? null : open,
														),
													150,
												);
											}}
											onKeyDown={(e) => handleNameKeyDown(e, exerciseIndex)}
											autoComplete="off"
										/>
										{suggestionFor === exerciseIndex && (
											<SuggestionList
												sections={suggestionsFor(ex.exerciseName)}
												usageFor={usageFor}
												highlightedIdx={highlightedIdx}
												onPick={(name) => selectSuggestion(exerciseIndex, name)}
											/>
										)}
									</div>
									{canDelete ? (
										<button
											type="button"
											className="sheet-x"
											aria-label={`Delete ${named || "Exercise"}`}
											onClick={() => onDelete(exerciseIndex)}
										>
											<X size={18} aria-hidden="true" />
										</button>
									) : (
										<Pencil
											className="wbm-name-pencil"
											size={16}
											aria-hidden="true"
										/>
									)}
								</div>

								{left[exerciseIndex] && suggestionFor !== exerciseIndex && (
									<ActivityCheck
										name={ex.exerciseName}
										onUse={(split) =>
											updateExercise(exerciseIndex, (prev) =>
												fromSplit(prev, split),
											)
										}
									/>
								)}

								{left[exerciseIndex] && suggestionFor !== exerciseIndex && (
									<NameCheck
										name={ex.exerciseName}
										kind={kind}
										matches={matchesFor(ex.exerciseName)}
										onUse={(name) => updateExerciseName(exerciseIndex, name)}
										onKeep={() => keepTyped(exerciseIndex)}
									/>
								)}

								<SetTable
									exercise={ex}
									onChange={(update) => {
										setSuggestionFor(null);
										updateExercise(exerciseIndex, update);
									}}
									lastSets={lastSetsFor(ex.exerciseName)}
									bodyWeight={bodyWeight}
									date={date}
									onWeightLogged={onWeightLogged}
								/>
							</div>
						);
					})}
				</div>
			)}
		</>
	);
}

function SuggestionList({ sections, highlightedIdx, onPick, usageFor }) {
	if (sections.length === 0) return null;
	let index = 0;
	return (
		<ul
			className="wbm-suggestions"
			role="listbox"
			aria-label="Exercise suggestions"
		>
			{sections.map(([heading, items]) => [
				heading && (
					<li key={heading} role="presentation" className="wbm-suggestion-head">
						{heading}
					</li>
				),
				...items.map((match) => {
					const { name } = match;
					const i = index++;
					return (
						<li
							key={name}
							role="option"
							aria-selected={i === highlightedIdx}
							className={`wbm-suggestion${i === highlightedIdx ? " wbm-suggestion--active" : ""}`}
							onMouseDown={() => onPick(name)}
						>
							<span className="wbm-suggestion-name">{name}</span>
							{(match.yourSessions > 0 || match.lifters > 0) && (
								<span className="wbm-suggestion-usage">{usageFor(match)}</span>
							)}
						</li>
					);
				}),
			])}
		</ul>
	);
}

/** The exercise as `split` says: its plain name, kind, and the numbers in set 1. */
function fromSplit(exercise, split) {
	const measured = split.distanceMeters != null;
	const kind = measured || isInclineWalk(split.name) ? "distance" : "time";
	return {
		...exercise,
		exerciseName: split.name,
		kind,
		sets: [
			{
				setNumber: 1,
				time: secondsToDigits(split.durationSeconds),
				...(measured && { distance: String(split.distance) }),
				// An incline walk's time alone still needs its speed.
				done: measured || kind === "time",
			},
		],
	};
}

/**
 * A name typed with numbers in it ("Run 3 miles 27:44"): offers to log it as
 * Run with 3 mi and 27:44 in its set, so every run stays one exercise.
 */
function ActivityCheck({ name, onUse }) {
	const { unit } = useWeightUnit();
	const found = splitActivityName(name);
	if (!found) return null;
	const dUnit = distanceUnit(found.name, unit);
	const distance =
		found.distanceMeters == null
			? null
			: fromMeters(found.distanceMeters, dUnit);
	const details = [
		distance != null && `${distance} ${dUnit}`,
		found.durationSeconds != null && clock(found.durationSeconds),
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<div className="wbm-did" role="status">
			<span>
				Log this as <b>{found.name}</b>: {details}?
			</span>
			<div className="wbm-did-actions">
				<button
					type="button"
					className="btn btn-sm btn-primary"
					onClick={() => onUse({ ...found, distance })}
				>
					Log as {found.name}
				</button>
			</div>
		</div>
	);
}

/** After leaving the name field: "Did you mean …?" or a ✓ for an existing lift. */
function NameCheck({ name, kind, matches, onUse, onKeep }) {
	const suggestion = closeSuggestion(name, matches);
	if (suggestion) {
		return (
			<div className="wbm-did" role="status">
				<span>
					Did you mean <b>{suggestion.name}</b>?
				</span>
				<span className="wbm-did-usage">
					{suggestion.yourSessions > 0
						? `You've logged it ${suggestion.yourSessions} time${suggestion.yourSessions === 1 ? "" : "s"}`
						: `Used by ${suggestion.lifters} lifter${suggestion.lifters === 1 ? "" : "s"} on the board`}
				</span>
				<div className="wbm-did-actions">
					<button
						type="button"
						className="btn btn-sm btn-primary"
						onClick={() => onUse(suggestion.name)}
					>
						Use {suggestion.name}
					</button>
					<button
						type="button"
						className="btn btn-sm btn-ghost"
						onClick={onKeep}
					>
						Keep “{name.trim()}”
					</button>
				</div>
			</div>
		);
	}
	if (matches?.exact?.yourSessions > 0 && matches.exact.name === name.trim()) {
		return (
			<span className="wbm-name-ok">
				✓ Matches your existing {kind === "lift" ? "lift" : "exercise"}
			</span>
		);
	}
	return null;
}
