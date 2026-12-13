import useSwipe from "../hooks/useSwipe";
import DayRings from "./DayRings";
import { addDays, formatDayLabel } from "../utils/date";
import { dayGoal, GOAL_METRICS } from "../utils/history";
import { buildDayRows } from "../utils/stats";
import "./WeekStrip.css";

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const weekStart = (iso) => addDays(iso, -new Date(`${iso}T12:00:00`).getDay());

/**
 * The week around `date`, a ring per day. Tap a day to open it; swipe for
 * the week before or after, never past `today`.
 */
export default function WeekStrip({
	date,
	today,
	nutrition,
	steps,
	goals,
	onPick,
	onSwipe,
}) {
	const start = weekStart(date);
	const days = LETTERS.map((_, i) => addDays(start, i));
	const rows = buildDayRows(days, [], nutrition, [], steps);
	const swipe = useSwipe({
		onRight: () => {
			onSwipe();
			onPick(addDays(date, -7));
		},
		onLeft: () => {
			onSwipe();
			const next = addDays(date, 7);
			onPick(next > today ? today : next);
		},
		canLeft: start < weekStart(today),
		// The ← → keys page the day below, not the week.
		keys: false,
	});

	return (
		<div
			className="week-strip ios-swipe"
			role="group"
			aria-label="Week"
			{...swipe}
		>
			{days.map((day, i) => {
				const future = day > today;
				return (
					<button
						key={day}
						type="button"
						className={
							"week-strip-day" +
							(day === date ? " is-picked" : "") +
							(day === today ? " is-today" : "")
						}
						aria-label={formatDayLabel(day)}
						aria-pressed={day === date}
						aria-current={day === today ? "date" : undefined}
						disabled={future}
						onClick={() => onPick(day)}
					>
						<span className="week-strip-dow" aria-hidden="true">
							{LETTERS[i]}
						</span>
						<span className="week-strip-face">
							<DayRings
								metrics={future ? [] : GOAL_METRICS}
								row={rows[i]}
								goalFor={(k, row) => dayGoal(k, row, goals)}
							/>
							<span className="week-strip-num">{Number(day.slice(8))}</span>
						</span>
					</button>
				);
			})}
		</div>
	);
}
