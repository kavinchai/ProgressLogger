// Keeps the page still behind a sheet while the iPhone's keyboard is open, and
// lifts the sheet instead. MainViewController.swift is the other half: it holds
// the page where it's told to and reports the keyboard's height. The website
// has neither, so none of this does anything there.
const SLIDE_MS = 300; // a little over Modal.css's padding-bottom transition

const tellApp = (scrollY) =>
	window.webkit?.messageHandlers?.sheet?.postMessage(scrollY);

let openSheets = 0;
tellApp(null); // a reload with a sheet open would leave the page held

/** Holds the page at `scrollY` until the returned function is called. */
export function holdPage(scrollY) {
	openSheets += 1;
	if (openSheets === 1) tellApp(scrollY);
	return () => {
		openSheets -= 1;
		if (openSheets === 0) tellApp(null);
	};
}

// Called by the app when the keyboard opens, changes size or closes (0).
window.setKeyboardHeight = (height) => {
	const field = document.activeElement;
	const typingIn = height > 0 ? field?.closest(".modal-overlay") : null;
	for (const sheet of document.querySelectorAll(".modal-overlay")) {
		if (sheet === typingIn)
			sheet.style.setProperty("--keyboard", `${height}px`);
		else sheet.style.removeProperty("--keyboard");
	}
	if (typingIn)
		setTimeout(() => field.scrollIntoView?.({ block: "nearest" }), SLIDE_MS);
};
