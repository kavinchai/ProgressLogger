import useWeightUnit from "../hooks/useWeightUnit";
import { weightLabel } from "../utils/workout";
import StatusRow from "./StatusRow";
import "./ExerciseRow.css";

/**
 * An exercise as a log row: name, PR badge and weight ("BW" or "BW + 25 lbs"
 * for a bodyweight exercise), then a pill per set's reps.
 */
export default function ExerciseRow({
	name,
	weight,
	sets,
	isPR,
	bodyweight = false,
	addedWeightLbs = 0,
}) {
	const { unit, toDisplay } = useWeightUnit();
	return (
		<StatusRow
			status="done"
			title={
				<span className="exercise-row-name">
					{name}
					{isPR && <span className="pr-badge">PR</span>}
					{(bodyweight || Number.isFinite(weight)) && (
						<span className="exercise-row-weight">
							{weightLabel(
								{ weight, bodyweight, addedWeightLbs },
								unit,
								toDisplay,
							)}
						</span>
					)}
				</span>
			}
			detail={
				<span className="set-pills">
					{sets.map((s) => (
						<span key={s.id} className="set-pill">
							{s.reps ?? "--"}
						</span>
					))}
				</span>
			}
		/>
	);
}
