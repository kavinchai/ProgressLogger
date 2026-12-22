import { useState } from "react";
import useWeightLog from "../hooks/useWeightLog";
import useWeightUnit from "../hooks/useWeightUnit";
import { addDays, formatDayLabel, localDateStr } from "../utils/date";
import { sevenDayAverage } from "../utils/workout";
import WeightModal from "./WeightModal";
import "./BodyWeightAverage.css";

const monthDay = (iso) => formatDayLabel(iso).split(", ")[1];

/**
 * Body weight averaged over today and the 6 days before, at the top of
 * Progress. Only those days count: with none there's no number.
 */
export default function BodyWeightAverage() {
	const { data: weights, refetch } = useWeightLog();
	const { unit, toDisplay } = useWeightUnit();
	const [logging, setLogging] = useState(false);
	const today = localDateStr(new Date());
	const average = sevenDayAverage(Array.isArray(weights) ? weights : [], today);
	const title = "Body Weight · 7-Day Average";

	let detail;
	if (average?.count === 1) {
		const day = weights.find(
			(w) => w.logDate >= average.from && w.logDate <= today,
		).logDate;
		detail = `From 1 weigh-in · ${day === today ? "today" : monthDay(day)}`;
	} else if (average) {
		detail = `From ${average.count} weigh-ins · ${monthDay(average.from)} – ${monthDay(today)}`;
	}

	return (
		<section className="ios-section" aria-label={title}>
			<div className="ios-group bw-average">
				<span className="bw-average-title">{title}</span>
				{average ? (
					<>
						<span className="bw-average-value">
							{Math.round(toDisplay(average.averageLbs) * 10) / 10}{" "}
							<small>{unit}</small>
						</span>
						<span className="bw-average-detail">{detail}</span>
						<ol className="bw-days" aria-label="Weigh-ins in the last 7 days">
							{[-6, -5, -4, -3, -2, -1, 0].map((n) => {
								const day = addDays(today, n);
								const w = weights.filter((x) => x.logDate === day).pop();
								const shown = w && Math.round(toDisplay(w.weightLbs) * 10) / 10;
								return (
									<li
										key={day}
										className={"bw-day" + (w ? " bw-day--logged" : "")}
										aria-label={`${monthDay(day)}: ${w ? `${shown} ${unit}` : "no weigh-in"}`}
									>
										<span className="bw-day-box" aria-hidden="true" />
										<span aria-hidden="true">{Number(day.slice(8))}</span>
									</li>
								);
							})}
						</ol>
					</>
				) : (
					<>
						<span className="bw-average-value bw-average-value--none">—</span>
						<span className="bw-average-detail">
							No weigh-ins in the last 7 days
						</span>
						<button
							type="button"
							className="btn btn-sm btn-primary bw-average-log"
							onClick={() => setLogging(true)}
						>
							Log Weight
						</button>
					</>
				)}
			</div>
			{logging && (
				<WeightModal
					prefillDate={today}
					weights={weights}
					onClose={() => setLogging(false)}
					onSaved={refetch}
				/>
			)}
		</section>
	);
}
