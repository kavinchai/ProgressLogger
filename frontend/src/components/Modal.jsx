import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { springEasing } from "../utils/spring";
import "./Modal.css";

const DRAG_CLOSE_PX = 80; // drag the sheet down this far to close it
const FLICK_PX_PER_MS = 0.5; // or flick it down at least this fast
const FLICK_MIN_MS = 40; // a real flick takes at least this long
const PHONE = "(max-width: 640px)";
const BEHIND_MS = 500; // the page behind springs back in about this long

/**
 * On a phone, while a sheet is open the page behind shrinks back with
 * rounded corners, like iOS (CSS: html.sheet-behind in Modal.css). The page
 * is pinned where it was scrolled to so it can shrink without jumping, and
 * unpinned once it has grown back.
 */
let openSheets = 0;
let unpinTimer;
let pinnedY = 0;
function pushPageBehind() {
	if (!window.matchMedia?.(PHONE).matches) return false;
	const root = document.getElementById("root");
	if (openSheets++ === 0 && root) {
		clearTimeout(unpinTimer);
		if (!root.classList.contains("page-pinned")) {
			pinnedY = window.scrollY;
			root.classList.add("page-pinned");
			root.scrollTop = pinnedY;
		}
	}
	document.documentElement.classList.add("sheet-behind");
	return true;
}
function popPageBehind() {
	if (--openSheets > 0) return;
	document.documentElement.classList.remove("sheet-behind");
	const root = document.getElementById("root");
	if (!root) return;
	unpinTimer = setTimeout(() => {
		root.classList.remove("page-pinned");
		// Marked so the tab bar doesn't take the jump back for a scroll down.
		document.documentElement.dataset.restoringScroll = "1";
		window.scrollTo(0, pinnedY);
		requestAnimationFrame(() =>
			requestAnimationFrame(
				() => delete document.documentElement.dataset.restoringScroll,
			),
		);
	}, BEHIND_MS);
}

// The page's styles as constructable sheets, for the closing copy below.
function pageStyles() {
	const sheets = [];
	for (const sheet of document.styleSheets) {
		try {
			const copy = new CSSStyleSheet();
			copy.replaceSync([...sheet.cssRules].map((r) => r.cssText).join("\n"));
			sheets.push(copy);
		} catch {
			// A sheet whose rules can't be read is skipped.
		}
	}
	return sheets;
}

/**
 * Plays the close animation on an inert copy of the sheet, so it slides away
 * however it was closed (Cancel, Save, Esc, a tap outside or a drag). The copy
 * sits in a closed shadow root, so nothing on the page can find or reach it.
 */
function animateClose(overlay) {
	const reduce = window.matchMedia?.(
		"(prefers-reduced-motion: reduce)",
	).matches;
	if (
		!overlay ||
		reduce ||
		typeof overlay.animate !== "function" ||
		!("adoptedStyleSheets" in Document.prototype)
	)
		return;
	const ghost = overlay.cloneNode(true);
	// Keep what was typed, which cloneNode leaves out.
	const fields = overlay.querySelectorAll("input, textarea, select");
	ghost.querySelectorAll("input, textarea, select").forEach((el, i) => {
		el.value = fields[i].value;
	});
	ghost.style.pointerEvents = "none";
	ghost.style.animation = "none";
	const host = document.createElement("div");
	host.setAttribute("aria-hidden", "true");
	host.inert = true;
	const shadow = host.attachShadow({ mode: "closed" });
	shadow.adoptedStyleSheets = pageStyles();
	shadow.appendChild(ghost);
	document.body.appendChild(host);
	const box = ghost.querySelector(".modal-box");
	box.style.animation = "none";
	const from = box.style.transform || "translateY(0)";
	const sheet = window.matchMedia?.("(max-width: 640px)").matches;
	const spring = springEasing("sheet");
	ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
		duration: 300,
		easing: "ease",
		fill: "forwards",
	});
	box
		.animate(
			sheet
				? [{ transform: from }, { transform: "translateY(100%)" }]
				: [
						{ opacity: 1, transform: "scale(1)" },
						{ opacity: 0, transform: "scale(0.97)" },
					],
			sheet
				? { ...spring, fill: "forwards" }
				: { duration: 180, easing: "ease", fill: "forwards" },
		)
		.finished.finally(() => host.remove());
}

/**
 * Pass `grouped` for a sheet of iOS grouped lists (gray behind the rows).
 * Pass `form` ({ id, saving, disabled?, saveLabel?, savingLabel? }) for an iOS-style form
 * sheet: Cancel, the title and Save (or saveLabel) across the top, where Save submits the
 * form with that id.
 */
export default function Modal({ title, onClose, children, form, grouped }) {
	const modalRef = useRef(null);
	const closeButtonRef = useRef(null);
	const previousActiveElement = useRef(null);
	const drag = useRef(null); // { startY, y, samples } while a finger is down
	const [dragY, setDragY] = useState(0);
	const overlayRef = useRef(null);
	const [outside] = useState(
		() =>
			Boolean(window.matchMedia?.(PHONE).matches) &&
			Boolean(document.getElementById("root")),
	);

	useLayoutEffect(() => {
		const overlay = overlayRef.current;
		// Only once the sheet has really left the page: React's development
		// mode also runs this clean-up while the sheet stays open.
		return () =>
			queueMicrotask(() => {
				if (!overlay.isConnected) animateClose(overlay);
			});
	}, []);

	// Save the element that triggered the modal (for focus restoration)
	useEffect(() => {
		previousActiveElement.current = document.activeElement;
	}, []);

	// Set initial focus to the close button
	useEffect(() => {
		if (closeButtonRef.current) {
			closeButtonRef.current.focus();
		}
	}, []);

	// Handle Escape key
	useEffect(() => {
		const handler = (e) => {
			if (e.key === "Escape") onClose();
		};
		document.addEventListener("keydown", handler);
		return () => document.removeEventListener("keydown", handler);
	}, [onClose]);

	// Focus trap: keep Tab focus within the modal
	useEffect(() => {
		const handler = (e) => {
			if (e.key !== "Tab" || !modalRef.current) return;
			const focusableElements = modalRef.current.querySelectorAll(
				'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
			);
			if (focusableElements.length === 0) return;
			const firstElement = focusableElements[0];
			const lastElement = focusableElements[focusableElements.length - 1];
			const activeElement = document.activeElement;

			if (e.shiftKey) {
				// Shift+Tab on first element → focus last element
				if (activeElement === firstElement) {
					e.preventDefault();
					lastElement.focus();
				}
			} else {
				// Tab on last element → focus first element
				if (activeElement === lastElement) {
					e.preventDefault();
					firstElement.focus();
				}
			}
		};
		document.addEventListener("keydown", handler);
		return () => document.removeEventListener("keydown", handler);
	}, []);

	// On a phone the page behind shrinks back while the sheet is open.
	useEffect(() => {
		const pushed = pushPageBehind();
		return () => {
			if (pushed) popPageBehind();
		};
	}, []);

	// Hide body scrollbar and restore focus on close
	useEffect(() => {
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = "";
			// Restore focus to the element that triggered the modal
			if (
				previousActiveElement.current &&
				typeof previousActiveElement.current.focus === "function"
			) {
				previousActiveElement.current.focus();
			}
		};
	}, []);

	// Drag the handle or header down to close, like an iOS sheet: it follows
	// the finger 1:1 and closes if dragged far enough or flicked down; anything
	// else springs back. Grabbing it while it's still rising catches it where
	// it is.
	const dragHandlers = {
		onTouchStart: (e) => {
			const box = modalRef.current;
			let from = 0;
			if (box?.getAnimations) {
				const t = getComputedStyle(box).transform;
				from = t && t !== "none" ? Math.max(new DOMMatrix(t).m42, 0) : 0;
				box.getAnimations().forEach((a) => a.cancel());
			}
			const y = e.touches[0].clientY;
			drag.current = {
				startY: y - from,
				from,
				y: from,
				samples: [{ y, t: performance.now() }],
			};
			if (from > 0) setDragY(from);
		},
		onTouchMove: (e) => {
			if (!drag.current) return;
			const y = e.touches[0].clientY;
			drag.current.y = Math.max(y - drag.current.startY, 0);
			drag.current.samples = [
				...drag.current.samples.slice(-4),
				{ y, t: performance.now() },
			];
			setDragY(drag.current.y);
		},
		onTouchEnd: () => {
			const d = drag.current;
			drag.current = null;
			if (!d) return;
			// Speed over the last 100ms of the drag (px/ms, down is positive).
			const now = performance.now();
			const recent = d.samples.filter((s) => now - s.t <= 100);
			const first = recent[0];
			const last = d.samples[d.samples.length - 1];
			const dt = first ? last.t - first.t : 0;
			const speed = dt >= 8 ? (last.y - first.y) / dt : 0;
			const flick =
				d.y > 0 &&
				speed >= FLICK_PX_PER_MS &&
				now - d.samples[0].t >= FLICK_MIN_MS;
			// Caught while still rising, only the finger's own travel counts.
			if (d.y - d.from >= DRAG_CLOSE_PX || flick) onClose();
			else setDragY(0);
		},
	};
	dragHandlers.onTouchCancel = dragHandlers.onTouchEnd;

	const titleId = `modal-title-${Math.random().toString(36).slice(2, 9)}`;

	const sheet = (
		<div className="modal-overlay" ref={overlayRef} onClick={onClose}>
			<dialog
				open
				className={"modal-box" + (form || grouped ? " modal-box--sheet" : "")}
				onClick={(e) => e.stopPropagation()}
				ref={modalRef}
				aria-modal="true"
				aria-labelledby={titleId}
				style={
					dragY > 0
						? { transform: `translateY(${dragY}px)`, transition: "none" }
						: undefined
				}
			>
				<div
					className="modal-drag-handle"
					aria-hidden="true"
					{...dragHandlers}
				/>
				<div
					className={"modal-header" + (form ? " modal-header--form" : "")}
					{...dragHandlers}
				>
					{form && (
						<button
							type="button"
							className="modal-header-btn"
							ref={closeButtonRef}
							onClick={onClose}
						>
							Cancel
						</button>
					)}
					<span className="modal-title" id={titleId}>
						{title}
					</span>
					{form ? (
						<button
							type="submit"
							form={form.id}
							className="modal-header-btn modal-header-save"
							disabled={form.saving || form.disabled}
						>
							{form.saving
								? (form.savingLabel ?? "Saving…")
								: (form.saveLabel ?? "Save")}
						</button>
					) : (
						<button
							className="modal-close"
							ref={closeButtonRef}
							onClick={onClose}
							aria-label="Close"
						>
							&times;
						</button>
					)}
				</div>
				<div className="modal-body">{children}</div>
			</dialog>
		</div>
	);
	// On a phone the sheet sits outside the app so the page behind can shrink
	// without taking the sheet with it.
	return outside ? createPortal(sheet, document.body) : sheet;
}
