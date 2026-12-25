import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import MoreMenu from "./MoreMenu";
import { tapLight } from "../native/haptics";
import "./SwipeRow.css";

const REVEAL = 80; // px the row slides to show Delete
const DRAG_START = 8; // px before a touch counts as a swipe
const LONG_PRESS_MS = 500;
const FULL_SWIPE = 0.65; // swiped past this share of the row, letting go deletes

// The row whose Delete is showing, as iOS allows only one: opening another
// closes it.
let openRow = null;

/**
 * A log entry, iOS style: tap it to edit, swipe left to reveal Delete, or
 * long-press for a menu with Edit and Delete. On the website (no touch) the
 * same menu sits behind a ••• button. Without `onDelete` it's tap-to-edit only.
 * Without `onOpen` the content is a plain row (say, of inputs) that only
 * swipes to delete: no tap target, chevron or long press.
 */
export default function SwipeRow({
	label,
	openLabel,
	onOpen,
	onDelete,
	className = "",
	children,
}) {
	const [offset, setOffset] = useState(0);
	const [dragging, setDragging] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	const [full, setFull] = useState(false); // swiped far enough to delete
	const rowRef = useRef(null);
	const touch = useRef(null); // { x, y, base, swiping, width, full }
	const longPress = useRef(null);
	// Set after a long press opens the menu, so lifting the finger doesn't
	// also open the editor. Cleared on the next touch.
	const suppressClick = useRef(false);
	const revealed = offset !== 0;
	const close = useRef(() => setOffset(0));

	useEffect(() => {
		if (!revealed) return;
		if (openRow && openRow !== close) openRow.current();
		openRow = close;
		return () => {
			if (openRow === close) openRow = null;
		};
	}, [revealed]);

	function cancelLongPress() {
		clearTimeout(longPress.current);
		longPress.current = null;
	}

	function onTouchStart(e) {
		const t = e.touches[0];
		suppressClick.current = false;
		touch.current = {
			x: t.clientX,
			y: t.clientY,
			base: offset,
			swiping: false,
			width: rowRef.current?.offsetWidth || 0,
			full: false,
		};
		cancelLongPress();
		if (!onOpen) return;
		longPress.current = setTimeout(() => {
			longPress.current = null;
			touch.current = null;
			suppressClick.current = true;
			setOffset(0);
			setMenuOpen(true);
			tapLight();
		}, LONG_PRESS_MS);
	}

	function onTouchMove(e) {
		const start = touch.current;
		if (!start) return;
		const t = e.touches[0];
		const dx = t.clientX - start.x;
		const dy = t.clientY - start.y;
		if (Math.abs(dx) > DRAG_START || Math.abs(dy) > DRAG_START)
			cancelLongPress();
		if (!onDelete) return;
		if (!start.swiping) {
			// Mostly-vertical drags are scrolling, not swiping.
			if (Math.abs(dx) <= DRAG_START || Math.abs(dx) <= Math.abs(dy)) return;
			start.swiping = true;
			setDragging(true);
		}
		// Past the Delete button the red action keeps growing with the finger;
		// beyond about two thirds of the row it snaps (with a tick) to delete.
		const limit = Math.max(start.width, REVEAL);
		const next = Math.min(0, Math.max(-limit, start.base + dx));
		const past = start.width > REVEAL && -next > start.width * FULL_SWIPE;
		if (past !== start.full) {
			if (past) tapLight();
			start.full = past;
			setFull(past);
		}
		setOffset(next);
	}

	function onTouchEnd(e) {
		cancelLongPress();
		const start = touch.current;
		touch.current = null;
		if (!start?.swiping) return;
		// Stop the browser turning the end of a swipe into a tap.
		if (e.cancelable) e.preventDefault();
		setDragging(false);
		setFull(false);
		// `start.full`, not the state: a fast swipe ends before the row redraws.
		if (start.full) {
			setOffset(0);
			onDelete();
			return;
		}
		setOffset((current) => (current < -REVEAL / 2 ? -REVEAL : 0));
	}

	// iOS took over the touch (going home, a call): close the row, never delete.
	function onTouchCancel() {
		cancelLongPress();
		touch.current = null;
		setDragging(false);
		setFull(false);
		setOffset(0);
	}

	function handleClick() {
		if (suppressClick.current) {
			suppressClick.current = false;
			return;
		}
		if (revealed) {
			setOffset(0);
			return;
		}
		onOpen?.();
	}

	const menuItems = [
		{ label: "Edit", onSelect: () => onOpen?.(), hidden: !onOpen },
		{
			label: "Delete",
			onSelect: () => onDelete?.(),
			destructive: true,
			hidden: !onDelete,
		},
	];

	return (
		<div
			ref={rowRef}
			className={
				"swipe-row " +
				className +
				(revealed || dragging ? "" : " swipe-row--closed")
			}
		>
			{onDelete && (
				<button
					type="button"
					className={
						"swipe-row-delete" + (full ? " swipe-row-delete--full" : "")
					}
					style={-offset > REVEAL ? { width: `${-offset}px` } : undefined}
					aria-label={`Delete ${label}`}
					aria-hidden={!revealed}
					tabIndex={revealed ? 0 : -1}
					onClick={() => {
						setOffset(0);
						onDelete();
					}}
				>
					Delete
				</button>
			)}
			<div
				className={
					"swipe-row-front" + (dragging ? " swipe-row-front--dragging" : "")
				}
				style={revealed ? { transform: `translateX(${offset}px)` } : undefined}
			>
				<div
					className={
						"swipe-row-main" + (onOpen ? "" : " swipe-row-main--plain")
					}
					{...(onOpen && {
						role: "button",
						tabIndex: 0,
						"aria-label": openLabel,
						onKeyDown: (e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								onOpen();
							}
						},
					})}
					onClick={handleClick}
					onTouchStart={onTouchStart}
					onTouchMove={onTouchMove}
					onTouchEnd={onTouchEnd}
					onTouchCancel={onTouchCancel}
					onContextMenu={onOpen ? (e) => e.preventDefault() : undefined}
				>
					<div className="swipe-row-content">{children}</div>
					{onOpen && (
						<ChevronRight
							size={16}
							className={
								"swipe-row-chevron" +
								(onDelete ? " swipe-row-chevron--menu" : "")
							}
							aria-hidden="true"
						/>
					)}
				</div>
				{onDelete && (
					<MoreMenu
						label={`More actions for ${label}`}
						items={menuItems}
						open={menuOpen}
						onOpenChange={setMenuOpen}
						className="swipe-row-more"
					/>
				)}
			</div>
		</div>
	);
}
