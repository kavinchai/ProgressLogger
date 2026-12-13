/**
 * "‹ Swipe for earlier days", or "‹ Swipe to change days ›" when there are
 * later ones too.
 */
export default function SwipeHint({ unit, both }) {
	return (
		<p className="swipe-hint">
			<span aria-hidden="true">‹ </span>
			{both ? `Swipe to change ${unit}` : `Swipe for earlier ${unit}`}
			{both && <span aria-hidden="true"> ›</span>}
		</p>
	);
}
