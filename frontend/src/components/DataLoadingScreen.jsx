import { Check } from "lucide-react";
import "./DataLoadingScreen.css";

// What prefetchAll downloads, in the order shown.
const ITEMS = [
	["/workouts", "Workouts"],
	["/nutrition", "Meals"],
	["/weight", "Weight"],
	["/steps", "Steps"],
	["/progress/prs", "Personal records"],
	["/progress/strength", "Strength progress"],
	["/profile/goals", "Goals"],
];

/**
 * Right after signing in: covers the app while all the user's data is saved
 * on the phone for offline use, ticking off each piece as it arrives.
 */
export default function DataLoadingScreen({ done }) {
	const count = ITEMS.filter(([key]) => done.has(key)).length;
	return (
		<div
			className="data-loading"
			role="dialog"
			aria-modal="true"
			aria-labelledby="data-loading-title"
		>
			<div className="data-loading-inner">
				<p className="data-loading-brand">Progress Logger</p>
				<h1 id="data-loading-title" className="data-loading-title">
					Getting your data ready
				</h1>
				<p className="data-loading-lead">
					Saving everything on your phone so you can look back at it even
					offline.
				</p>
				<div
					className="data-loading-bar"
					role="progressbar"
					aria-label="Data saved"
					aria-valuemin={0}
					aria-valuemax={ITEMS.length}
					aria-valuenow={count}
				>
					<i style={{ width: `${(count / ITEMS.length) * 100}%` }} />
				</div>
				<p className="data-loading-count">
					{count} of {ITEMS.length}
				</p>
				<ul className="data-loading-list">
					{ITEMS.map(([key, label]) => (
						<li key={key} className={done.has(key) ? "is-done" : undefined}>
							<span className="data-loading-icon" aria-hidden="true">
								{done.has(key) && <Check size={13} strokeWidth={3} />}
							</span>
							{label}
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}
