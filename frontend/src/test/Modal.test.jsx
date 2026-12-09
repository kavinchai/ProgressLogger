import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Modal from "../components/Modal";

vi.mock("../components/Modal.css", () => ({}));

describe("Modal", () => {
	it("renders the title", () => {
		render(
			<Modal title="Test Title" onClose={() => {}}>
				<p>content</p>
			</Modal>,
		);
		expect(screen.getByText(/Test Title/)).toBeInTheDocument();
	});

	it("renders children", () => {
		render(
			<Modal title="Title" onClose={() => {}}>
				<p>Hello World</p>
			</Modal>,
		);
		expect(screen.getByText("Hello World")).toBeInTheDocument();
	});

	it("calls onClose when the X button is clicked", async () => {
		const onClose = vi.fn();
		render(
			<Modal title="Title" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
		await userEvent.click(screen.getByRole("button", { name: /close/i }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("calls onClose when clicking the overlay", async () => {
		const onClose = vi.fn();
		const { container } = render(
			<Modal title="Title" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
		const overlay = container.querySelector(".modal-overlay");
		await userEvent.click(overlay);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("does NOT call onClose when clicking inside the modal box", async () => {
		const onClose = vi.fn();
		const { container } = render(
			<Modal title="Title" onClose={onClose}>
				<p>inside content</p>
			</Modal>,
		);
		const box = container.querySelector(".modal-box");
		await userEvent.click(box);
		expect(onClose).not.toHaveBeenCalled();
	});

	it("calls onClose when Escape key is pressed", () => {
		const onClose = vi.fn();
		render(
			<Modal title="Title" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
		fireEvent.keyDown(document, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("does NOT call onClose for other key presses", () => {
		const onClose = vi.fn();
		render(
			<Modal title="Title" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
		fireEvent.keyDown(document, { key: "Enter" });
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("Modal — native dialog", () => {
	it("renders its box as an open native <dialog> named by the title", () => {
		render(
			<Modal title="Log Weight" onClose={() => {}}>
				<p>content</p>
			</Modal>,
		);
		const dialog = screen.getByRole("dialog", { name: "Log Weight" });
		expect(dialog.tagName).toBe("DIALOG");
		expect(dialog).toHaveAttribute("open");
	});
});

describe("Modal — drag down to close", () => {
	function drag(el, ...ys) {
		fireEvent.touchStart(el, { touches: [{ clientY: 100 }] });
		for (const y of ys) fireEvent.touchMove(el, { touches: [{ clientY: y }] });
		fireEvent.touchEnd(el, { touches: [] });
	}

	function renderModal(onClose) {
		render(
			<Modal title="Log Weight" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
		return {
			dialog: screen.getByRole("dialog", { name: "Log Weight" }),
			header: screen.getByText("Log Weight"),
		};
	}

	it("closes when the header is dragged down far enough", () => {
		const onClose = vi.fn();
		const { header } = renderModal(onClose);
		drag(header, 150, 250);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("follows your finger while dragging", () => {
		const { dialog, header } = renderModal(vi.fn());
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		fireEvent.touchMove(header, { touches: [{ clientY: 160 }] });
		expect(dialog.style.transform).toBe("translateY(60px)");
	});

	it("springs back after a short drag", () => {
		const onClose = vi.fn();
		const { dialog, header } = renderModal(onClose);
		drag(header, 130);
		expect(onClose).not.toHaveBeenCalled();
		expect(dialog.style.transform).toBe("");
	});

	it("doesn't move when dragged up", () => {
		const onClose = vi.fn();
		const { dialog, header } = renderModal(onClose);
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		fireEvent.touchMove(header, { touches: [{ clientY: 20 }] });
		expect(dialog.style.transform).toBe("");
		fireEvent.touchEnd(header, { touches: [] });
		expect(onClose).not.toHaveBeenCalled();
	});

	it("doesn't close when you scroll the content", () => {
		const onClose = vi.fn();
		renderModal(onClose);
		drag(screen.getByText("content"), 250, 400);
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("Modal — flick and the page behind", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		delete window.matchMedia;
	});

	function renderModal(onClose = vi.fn()) {
		return render(
			<Modal title="Log Weight" onClose={onClose}>
				<p>content</p>
			</Modal>,
		);
	}

	it("a quick flick down closes it even if it's short", () => {
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => now);
		const onClose = vi.fn();
		renderModal(onClose);
		const header = screen.getByText("Log Weight");
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		now = 40;
		fireEvent.touchMove(header, { touches: [{ clientY: 130 }] });
		fireEvent.touchEnd(header, { touches: [] });
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("a short drag that's over in a few milliseconds isn't a flick", () => {
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => now);
		const onClose = vi.fn();
		renderModal(onClose);
		const header = screen.getByText("Log Weight");
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		now = 5;
		fireEvent.touchMove(header, { touches: [{ clientY: 120 }] });
		now = 12;
		fireEvent.touchMove(header, { touches: [{ clientY: 140 }] });
		fireEvent.touchEnd(header, { touches: [] });
		expect(onClose).not.toHaveBeenCalled();
	});

	it("grabbed while still rising, a short drag keeps it open", () => {
		const onClose = vi.fn();
		renderModal(onClose);
		const dialog = screen.getByRole("dialog", { name: "Log Weight" });
		dialog.getAnimations = () => [{ cancel: vi.fn() }];
		// jsdom has no DOMMatrix: read the translateY from a matrix().
		vi.stubGlobal(
			"DOMMatrix",
			class {
				constructor(t) {
					this.m42 = Number(t.match(/([-\d.]+)\)$/)[1]);
				}
			},
		);
		vi.spyOn(window, "getComputedStyle").mockReturnValue({
			transform: "matrix(1, 0, 0, 1, 0, 300)",
		});
		const header = screen.getByText("Log Weight");
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		expect(dialog.style.transform).toBe("translateY(300px)"); // caught where it was
		fireEvent.touchMove(header, { touches: [{ clientY: 140 }] });
		fireEvent.touchEnd(header, { touches: [] });
		expect(onClose).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});

	it("a slow short drag still springs back", () => {
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => now);
		const onClose = vi.fn();
		renderModal(onClose);
		const header = screen.getByText("Log Weight");
		fireEvent.touchStart(header, { touches: [{ clientY: 100 }] });
		now = 400;
		fireEvent.touchMove(header, { touches: [{ clientY: 130 }] });
		now = 500;
		fireEvent.touchEnd(header, { touches: [] });
		expect(onClose).not.toHaveBeenCalled();
	});

	it("on a phone it sits on top of the app, outside it", () => {
		window.matchMedia = (q) => ({
			matches: q === "(max-width: 640px)",
			addEventListener() {},
			removeEventListener() {},
		});
		const root = document.createElement("div");
		root.id = "root";
		document.body.appendChild(root);
		const { unmount } = renderModal();
		expect(document.querySelector(".modal-overlay").parentElement).toBe(
			document.body,
		);
		unmount();
		root.remove();
	});

	it("on a phone the page behind shrinks back while it's open", () => {
		window.matchMedia = (q) => ({
			matches: q === "(max-width: 640px)",
			addEventListener() {},
			removeEventListener() {},
		});
		const { unmount } = renderModal();
		expect(document.documentElement).toHaveClass("sheet-behind");
		unmount();
		expect(document.documentElement).not.toHaveClass("sheet-behind");
	});

	it("on a wide screen the page stays as it is", () => {
		renderModal();
		expect(document.documentElement).not.toHaveClass("sheet-behind");
	});
});

describe("Modal — form sheet header", () => {
	function renderSheet({ onClose = vi.fn(), onSubmit = vi.fn(), saving } = {}) {
		render(
			<Modal title="Weight" onClose={onClose} form={{ id: "f1", saving }}>
				<form
					id="f1"
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<input aria-label="Weight" />
				</form>
			</Modal>,
		);
		return { onClose, onSubmit };
	}

	it("shows Cancel, the title and Save across the top instead of ×", () => {
		renderSheet();
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Close" }),
		).not.toBeInTheDocument();
		expect(screen.getByRole("dialog", { name: "Weight" })).toBeInTheDocument();
	});

	it("puts focus on Cancel when it opens, and Esc still closes it", () => {
		const { onClose } = renderSheet();
		expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
		fireEvent.keyDown(document, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("Cancel closes the sheet", async () => {
		const { onClose } = renderSheet();
		await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("Save submits the form", async () => {
		const { onSubmit, onClose } = renderSheet();
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(onClose).not.toHaveBeenCalled();
	});

	it("shows Saving… and can't be pressed again while saving", () => {
		renderSheet({ saving: true });
		expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
	});
});
