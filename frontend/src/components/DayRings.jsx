import { ringProgress } from "../utils/history";

// Ring radii in a 44 × 44 box, outermost first (see GOAL_METRICS). With the
// 3-wide stroke they leave room for a two-digit date inside.
const RADII = [20.5, 17, 13.5];

/** A day's goal rings, filled toward each goal (History calendar, Today's week). */
export default function DayRings({ metrics, row, goalFor }) {
	return (
		<svg viewBox="0 0 44 44" className="hcal-rings" aria-hidden="true">
			{metrics.map((k, j) => {
				const r = RADII[j];
				const p = ringProgress(row[k], goalFor(k, row));
				const c = 2 * Math.PI * r;
				return (
					<g key={k} className={`hcal-ring--${k}`}>
						<circle className="hcal-track" cx="22" cy="22" r={r} />
						{p > 0 && (
							<circle
								className="hcal-fill"
								data-ring={k}
								data-progress={String(Math.round(p * 100) / 100)}
								cx="22"
								cy="22"
								r={r}
								strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`}
							/>
						)}
					</g>
				);
			})}
		</svg>
	);
}
