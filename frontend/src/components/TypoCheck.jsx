import "./WorkoutBuilderModal.css";

/** "Did you mean 195 lbs?" for a weight that looks like a typo (utils/typo). */
export default function TypoCheck({ typo, unit, usualLabel, onUse, onKeep }) {
	const weight = (n) => `${n.toLocaleString()} ${unit}`;
	return (
		<div
			className="wbm-did"
			role="alert"
			ref={(el) => el?.scrollIntoView?.({ block: "nearest" })}
		>
			<span>
				{typo.name && <b>{typo.name}: </b>}
				{weight(typo.value)} looks like a typo.
				{typo.usual != null && ` ${usualLabel} ${weight(typo.usual)}.`}
			</span>
			<div className="wbm-did-actions">
				{typo.fix != null && (
					<button
						type="button"
						className="btn btn-sm btn-primary"
						onClick={() => onUse(typo.fix)}
					>
						Use {weight(typo.fix)}
					</button>
				)}
				<button
					type="button"
					className="btn btn-sm btn-ghost"
					onClick={() => onKeep(typo.value)}
				>
					Keep {weight(typo.value)}
				</button>
			</div>
		</div>
	);
}
