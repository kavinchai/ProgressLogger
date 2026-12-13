import useWeightUnit from "../hooks/useWeightUnit";
import { activityRow, weightLabel } from "../utils/workout";
import StatusRow from "./StatusRow";
import "./ExerciseRow.css";

/**
 * An exercise as a log row: name and PR badge, then the weight ("BW" or
 * "BW + 25 lbs" for a bodyweight exercise) and a pill per set's reps. A run
 * or hold (`kind`) shows its pace or added weight and a pill per set's
 * distance and time.
 */
export default function ExerciseRow({
	name,
	weight,
	sets,
	isPR,
	bodyweight = false,
	addedWeightLbs = 0,
	kind,
}) {
	const { unit, toDisplay } = useWeightUnit();
	const activity = kind
		? activityRow({ name, kind, sets }, unit, toDisplay)
		: null;
	return (
		<StatusRow
			status="done"
			title={
				<span className="exercise-row-name">
					{name}
					{isPR && <span className="pr-badge">PR</span>}
				</span>
			}
			detail={
				activity ? (
					<span className="set-pills">
						{activity.label && (
							<span className="exercise-row-weight">{activity.label}</span>
						)}
						{activity.pills.map((p, i) => (
							<span key={sets[i].id ?? i} className="set-pill">
								{p}
							</span>
						))}
					</span>
				) : (
					<span className="set-pills">
						{(bodyweight || Number.isFinite(weight)) && (
							<span className="exercise-row-weight">
								{weightLabel(
									{ weight, bodyweight, addedWeightLbs },
									unit,
									toDisplay,
								)}
							</span>
						)}
						{sets.map((s) => (
							<span key={s.id} className="set-pill">
								{s.reps ?? "—"}
							</span>
						))}
					</span>
				)
			}
		/>
	);
}
