import { useRef, useState } from "react";
import usePopover from "../hooks/usePopover";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import "./MoreMenu.css";

/**
 * A ••• button with a short menu of actions, like iOS context menus:
 * destructive actions go last, in red. Items with `hidden` are left out.
 * `open`/`onOpenChange` let a parent open it too (e.g. on a long press).
 */
export default function MoreMenu({
	label,
	items,
	open,
	onOpenChange,
	className = "",
}) {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setOpen = onOpenChange ?? setOwnOpen;
	const triggerRef = useRef(null);
	const listRef = useRef(null);

	const shown = items.filter((item) => !item.hidden);
	const ordered = [
		...shown.filter((item) => !item.destructive),
		...shown.filter((item) => item.destructive),
	];

	const style = usePopover({
		open: isOpen,
		setOpen,
		triggerRef,
		listRef,
		gap: 4,
	});

	return (
		<div
			className={"more-menu " + className}
			// Taps inside the menu never count as taps on the row or card.
			onClick={(e) => e.stopPropagation()}
			onTouchStart={(e) => e.stopPropagation()}
		>
			<button
				ref={triggerRef}
				type="button"
				className="more-menu-trigger"
				aria-label={label}
				aria-haspopup="menu"
				aria-expanded={isOpen}
				onClick={() => setOpen(!isOpen)}
			>
				<MoreHorizontal size={18} aria-hidden="true" />
			</button>
			{isOpen &&
				createPortal(
					<div
						ref={listRef}
						className="more-menu-list"
						role="menu"
						aria-label={label}
						style={style}
					>
						{ordered.map((item) => (
							<button
								key={item.label}
								type="button"
								role="menuitem"
								className={
									"more-menu-item" +
									(item.destructive ? " more-menu-item--danger" : "")
								}
								onClick={() => {
									setOpen(false);
									item.onSelect();
								}}
							>
								{item.label}
							</button>
						))}
					</div>,
					document.body,
				)}
		</div>
	);
}
