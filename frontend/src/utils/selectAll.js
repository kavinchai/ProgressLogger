/**
 * Selects what's in a box that was just focused, so typing replaces it. It does
 * so again a frame later because iOS places the cursor after the tap has
 * focused the box, unless something's been typed by then.
 */
export function selectAll(box) {
	const { value } = box;
	box.select();
	requestAnimationFrame(() => {
		if (document.activeElement === box && box.value === value) box.select();
	});
}
