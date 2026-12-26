import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { MOBILE_QUERY } from "../hooks/useMediaQuery";
import { holdPage } from "../native/sheetKeyboard";
import { isIOSApp } from "../native/platform";
import "./Modal.css";

const DRAG_CLOSE_PX = 80; // drag the sheet down this far to close it
// A plain cubic-bezier, not springEasing(): iOS only runs cubic-bezier
// animations off the main thread, so a linear() spring makes sheets stutter.
const SPRING = "cubic-bezier(0.32, 0.72, 0, 1)";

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
	const sheet = window.matchMedia?.(MOBILE_QUERY).matches;
	ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
		duration: 300,
		easing: SPRING,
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
			{ duration: sheet ? 340 : 180, easing: SPRING, fill: "forwards" },
		)
		.finished.finally(() => host.remove());
}

/**
 * Pass `grouped` for a sheet of iOS grouped lists (gray behind the rows).
 * Pass `form` ({ id, saving, disabled?, saveLabel?, savingLabel?, closeLabel? }) for an
 * iOS-style form sheet: Cancel (or closeLabel), the title and Save (or saveLabel) across the top, where Save submits the
 * form with that id. With `form.done` it's a sheet that saves as you go (useAutoSave):
 * just the title and Done, which closes it like every other way out.
 */
export default function Modal({ title, onClose, children, form, grouped }) {
	const modalRef = useRef(null);
	const closeButtonRef = useRef(null);
	// What opened the sheet and where the page was. Read while rendering: an
	// autoFocus field takes focus, and can scroll the page, before any effect.
	const [before] = useState(() => ({
		focused: document.activeElement,
		scrollY: window.scrollY,
	}));
	const autoFocused = useRef(null);
	const drag = useRef(null); // { startY, y } while a finger is down
	const [dragY, setDragY] = useState(0);
	const overlayRef = useRef(null);

	useLayoutEffect(() => {
		const overlay = overlayRef.current;
		// Only once the sheet has really left the page: React's development
		// mode also runs this clean-up while the sheet stays open.
		return () =>
			queueMicrotask(() => {
				if (!overlay.isConnected) animateClose(overlay);
			});
	}, []);

	// Set initial focus to the close button, unless a field asked for it with
	// autoFocus. It's remembered because React's development mode runs this
	// twice, giving focus back to the page in between.
	useEffect(() => {
		const { activeElement } = document;
		if (modalRef.current.contains(activeElement))
			autoFocused.current = activeElement;
		// In the iPhone app without the keyboard's focus outline, which would
		// show when a widget opens a sheet before anything's been touched.
		(autoFocused.current ?? closeButtonRef.current)?.focus({
			focusVisible: isIOSApp() ? false : undefined,
		});
	}, []);

	useEffect(() => holdPage(before.scrollY), [before]);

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

	// Hide body scrollbar and restore focus on close
	useEffect(() => {
		document.body.style.overflow = "hidden";
		const { pathname } = window.location;
		return () => {
			document.body.style.overflow = "";
			// Safari scrolls the page under the sheet to fit the keyboard in.
			if (window.location.pathname === pathname)
				document.documentElement.scrollTop = before.scrollY;
			// Restore focus to the element that triggered the modal, unless another
			// sheet took this one's place and is ready to type in.
			if (document.activeElement?.closest("dialog")) return;
			if (before.focused && typeof before.focused.focus === "function") {
				before.focused.focus();
			}
		};
	}, [before]);

	// Drag the handle or header down to close, like an iOS sheet. A short
	// drag springs back.
	const dragHandlers = {
		onTouchStart: (e) => {
			drag.current = { startY: e.touches[0].clientY, y: 0 };
		},
		onTouchMove: (e) => {
			if (!drag.current) return;
			drag.current.y = Math.max(e.touches[0].clientY - drag.current.startY, 0);
			setDragY(drag.current.y);
		},
		onTouchEnd: () => {
			const dragged = drag.current?.y ?? 0;
			drag.current = null;
			if (dragged >= DRAG_CLOSE_PX) {
				// A sheet that saves on close says false when it couldn't: spring back.
				Promise.resolve(onClose()).then((ok) => ok === false && setDragY(0));
			} else setDragY(0);
		},
	};
	dragHandlers.onTouchCancel = dragHandlers.onTouchEnd;

	const titleId = useId();

	return (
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
					{form?.done && <span aria-hidden="true" />}
					{form && !form.done && (
						<button
							type="button"
							className="modal-header-btn"
							ref={closeButtonRef}
							onClick={onClose}
						>
							{form.closeLabel ?? "Cancel"}
						</button>
					)}
					<span className="modal-title" id={titleId}>
						{title}
					</span>
					{form?.done ? (
						<button
							type="button"
							className="modal-header-btn modal-header-save"
							ref={closeButtonRef}
							onClick={onClose}
						>
							Done
						</button>
					) : form ? (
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
}
