import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

	it("puts the page back where it was when it closes (the keyboard scrolls it)", () => {
		const page = document.documentElement;
		const { unmount } = render(
			<Modal title="Title" onClose={() => {}}>
				<p>content</p>
			</Modal>,
		);
		page.scrollTop = 120;
		unmount();
		expect(page.scrollTop).toBe(0);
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

	it("springs back up when a drag-to-close can't close (its save failed)", async () => {
		const onClose = vi.fn().mockResolvedValue(false);
		renderModal(onClose);
		const handle = document.querySelector(".modal-drag-handle");
		drag(handle, 250);
		expect(onClose).toHaveBeenCalled();
		await waitFor(() =>
			expect(screen.getByRole("dialog").style.transform).toBe(""),
		);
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

describe("Modal — Done sheet (saves as you go)", () => {
	function renderDone(onClose = vi.fn()) {
		render(
			<Modal title="Weight" onClose={onClose} form={{ done: true }}>
				<input aria-label="Weight" />
			</Modal>,
		);
		return onClose;
	}

	it("shows only the title and Done, with focus on Done", () => {
		renderDone();
		expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
		expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("Done calls onClose (the sheet's save-and-close)", async () => {
		const onClose = renderDone();
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

describe("Modal — with a field that asks for the keyboard", () => {
	it("leaves focus there, and gives it back to what opened the sheet", () => {
		const opener = document.createElement("button");
		document.body.append(opener);
		opener.focus();
		const { unmount } = render(
			<Modal title="Weight" onClose={() => {}} form={{ done: true }}>
				<input aria-label="Weight" autoFocus />
			</Modal>,
		);
		expect(screen.getByRole("textbox")).toHaveFocus();
		unmount();
		expect(opener).toHaveFocus();
		opener.remove();
	});
});

// MainViewController.swift is on the other side of these.
describe("Modal — the iPhone's keyboard", () => {
	const postMessage = vi.fn();
	const sheet = (title, children) => (
		<Modal title={title} onClose={() => {}}>
			{children}
		</Modal>
	);

	beforeEach(() => {
		postMessage.mockClear();
		window.webkit = { messageHandlers: { sheet: { postMessage } } };
	});
	afterEach(() => {
		delete window.webkit;
	});

	it("holds the page still until the last sheet closes", () => {
		window.scrollY = 240;
		const day = render(sheet("Day"));
		window.scrollY = 0;
		expect(postMessage.mock.calls).toEqual([[240]]);
		const weight = render(sheet("Weight"));
		weight.unmount();
		expect(postMessage).toHaveBeenCalledTimes(1);
		day.unmount();
		expect(postMessage).toHaveBeenLastCalledWith(null);
	});

	it("raises only the sheet being typed in, and puts it back", () => {
		render(sheet("Day", sheet("Weight", <input aria-label="Weight" />)));
		const raised = (name) =>
			screen
				.getByRole("dialog", { name })
				.closest(".modal-overlay")
				.style.getPropertyValue("--keyboard");
		screen.getByRole("textbox").focus();
		window.setKeyboardHeight(300);
		expect([raised("Day"), raised("Weight")]).toEqual(["", "300px"]);
		window.setKeyboardHeight(0);
		expect(raised("Weight")).toBe("");
	});
});
