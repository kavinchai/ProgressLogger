import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SwipeRow from "../components/SwipeRow";

vi.mock("../components/SwipeRow.css", () => ({}));
vi.mock("../components/MoreMenu.css", () => ({}));
vi.mock("../native/haptics", () => ({ tapLight: vi.fn() }));

import { tapLight } from "../native/haptics";

function renderRow(props = {}) {
	const onOpen = vi.fn();
	const onDelete = vi.fn();
	render(
		<SwipeRow
			label="Weight"
			openLabel="Edit weight"
			onOpen={onOpen}
			onDelete={onDelete}
			{...props}
		>
			<span>Weight</span>
			<span>185 lbs</span>
		</SwipeRow>,
	);
	return { onOpen, onDelete };
}

const main = () => screen.getByRole("button", { name: "Edit weight" });
// Hidden until swiped, so it has no accessible name to query by yet.
const swipeDelete = () => document.querySelector(".swipe-row-delete");

function swipe(el, ...xs) {
	fireEvent.touchStart(el, { touches: [{ clientX: 300, clientY: 100 }] });
	for (const x of xs)
		fireEvent.touchMove(el, { touches: [{ clientX: x, clientY: 102 }] });
	fireEvent.touchEnd(el, { touches: [] });
}

beforeEach(() => vi.clearAllMocks());

describe("SwipeRow — tap", () => {
	it("opens the entry when tapped", async () => {
		const { onOpen } = renderRow();
		await userEvent.click(main());
		expect(onOpen).toHaveBeenCalledTimes(1);
	});

	it("opens with the keyboard too", async () => {
		const { onOpen } = renderRow();
		main().focus();
		await userEvent.keyboard("{Enter}");
		expect(onOpen).toHaveBeenCalledTimes(1);
	});
});

describe("SwipeRow — swipe to delete", () => {
	it("reveals Delete after a swipe left, and Delete deletes", async () => {
		const { onDelete, onOpen } = renderRow();
		expect(swipeDelete()).toHaveAttribute("aria-hidden", "true");

		swipe(main(), 260, 200);

		expect(swipeDelete()).not.toHaveAttribute("aria-hidden", "true");
		expect(swipeDelete()).toHaveAccessibleName("Delete Weight");
		await userEvent.click(swipeDelete());
		expect(onDelete).toHaveBeenCalledTimes(1);
		expect(onOpen).not.toHaveBeenCalled();
	});

	it("hides the Delete behind a closed row, so none of its red shows", () => {
		renderRow();
		const row = document.querySelector(".swipe-row");
		expect(row).toHaveClass("swipe-row--closed");
		swipe(main(), 260, 200);
		expect(row).not.toHaveClass("swipe-row--closed");
	});

	it("springs back after a short swipe", () => {
		renderRow();
		swipe(main(), 285);
		expect(swipeDelete()).toHaveAttribute("aria-hidden", "true");
	});

	it("ignores a mostly vertical drag (scrolling)", () => {
		renderRow();
		fireEvent.touchStart(main(), { touches: [{ clientX: 300, clientY: 100 }] });
		fireEvent.touchMove(main(), { touches: [{ clientX: 270, clientY: 200 }] });
		fireEvent.touchEnd(main(), { touches: [] });
		expect(swipeDelete()).toHaveAttribute("aria-hidden", "true");
	});

	it("tapping an open row closes it instead of opening the entry", async () => {
		const { onOpen } = renderRow();
		swipe(main(), 260, 200);
		await userEvent.click(main());
		expect(onOpen).not.toHaveBeenCalled();
		expect(swipeDelete()).toHaveAttribute("aria-hidden", "true");
	});

	it("can't be swiped when there's nothing to delete", () => {
		renderRow({ onDelete: undefined });
		swipe(main(), 260, 200);
		expect(swipeDelete()).toBeNull();
	});
});

describe("SwipeRow — menu", () => {
	it("offers Edit and Delete in the ••• menu", async () => {
		const { onOpen, onDelete } = renderRow();
		const more = screen.getByRole("button", {
			name: "More actions for Weight",
		});

		await userEvent.click(more);
		await userEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
		expect(onOpen).toHaveBeenCalledTimes(1);

		await userEvent.click(more);
		await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
		expect(onDelete).toHaveBeenCalledTimes(1);
	});

	it("opens the menu on a long press, with a light tap", () => {
		vi.useFakeTimers();
		try {
			const { onOpen } = renderRow();
			fireEvent.touchStart(main(), {
				touches: [{ clientX: 300, clientY: 100 }],
			});
			act(() => vi.advanceTimersByTime(600));
			fireEvent.touchEnd(main(), { touches: [] });
			fireEvent.click(main());

			expect(screen.getByRole("menu")).toBeInTheDocument();
			expect(tapLight).toHaveBeenCalledTimes(1);
			expect(onOpen).not.toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});
});

afterEach(() => vi.useRealTimers());

describe("SwipeRow — without onOpen", () => {
	it("leaves its content usable: no tap target, no chevron, Delete still in the menu", async () => {
		const onDelete = vi.fn();
		render(
			<SwipeRow label="Set 1" onDelete={onDelete}>
				<input aria-label="Set 1 reps" />
			</SwipeRow>,
		);
		expect(
			screen.queryByRole("button", { name: /edit/i }),
		).not.toBeInTheDocument();
		expect(document.querySelector(".swipe-row-chevron")).toBeNull();
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "8");
		expect(screen.getByLabelText("Set 1 reps")).toHaveValue("8");
		await userEvent.click(
			screen.getByRole("button", { name: "More actions for Set 1" }),
		);
		await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
		expect(onDelete).toHaveBeenCalled();
	});
});

describe("SwipeRow — one open at a time", () => {
	it("swiping a second row closes the one already open", () => {
		render(
			<>
				<SwipeRow label="Set 1" onDelete={vi.fn()}>
					<span>first</span>
				</SwipeRow>
				<SwipeRow label="Set 2" onDelete={vi.fn()}>
					<span>second</span>
				</SwipeRow>
			</>,
		);
		const [first, second] = document.querySelectorAll(".swipe-row-main");
		const [del1, del2] = document.querySelectorAll(".swipe-row-delete");
		swipe(first, 280, 200);
		expect(del1).toHaveAttribute("aria-hidden", "false");
		swipe(second, 280, 200);
		expect(del2).toHaveAttribute("aria-hidden", "false");
		expect(del1).toHaveAttribute("aria-hidden", "true");
	});
});

describe("SwipeRow — › next to •••", () => {
	it("marks the › so a mouse hides it when the row also has •••", () => {
		renderRow();
		expect(document.querySelector(".swipe-row-chevron")).toHaveClass(
			"swipe-row-chevron--menu",
		);
	});

	it("keeps a plain › on a row with nothing to delete", () => {
		renderRow({ onDelete: undefined });
		expect(document.querySelector(".swipe-row-chevron")).not.toHaveClass(
			"swipe-row-chevron--menu",
		);
	});
});

describe("SwipeRow — full swipe", () => {
	// jsdom has no layout: make the row 300px wide.
	beforeEach(() => {
		Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
			configurable: true,
			get() {
				return this.classList?.contains("swipe-row") ? 300 : 0;
			},
		});
	});
	afterEach(() => {
		delete HTMLElement.prototype.offsetWidth;
	});

	it("the red action grows with the finger past the Delete button", () => {
		renderRow();
		fireEvent.touchStart(main(), { touches: [{ clientX: 300, clientY: 100 }] });
		fireEvent.touchMove(main(), { touches: [{ clientX: 160, clientY: 101 }] });
		expect(swipeDelete().style.width).toBe("140px");
	});

	it("past about two thirds it snaps with a tick, and letting go deletes", () => {
		const { onDelete } = renderRow();
		fireEvent.touchStart(main(), { touches: [{ clientX: 300, clientY: 100 }] });
		fireEvent.touchMove(main(), { touches: [{ clientX: 150, clientY: 101 }] });
		expect(tapLight).not.toHaveBeenCalled();
		fireEvent.touchMove(main(), { touches: [{ clientX: 90, clientY: 101 }] });
		expect(tapLight).toHaveBeenCalledTimes(1);
		expect(swipeDelete()).toHaveClass("swipe-row-delete--full");
		fireEvent.touchMove(main(), { touches: [{ clientX: 80, clientY: 101 }] });
		expect(tapLight).toHaveBeenCalledTimes(1); // once per crossing
		fireEvent.touchEnd(main(), { touches: [] });
		expect(onDelete).toHaveBeenCalledTimes(1);
	});

	it("a fast swipe that ends before the row redraws still deletes", () => {
		const { onDelete } = renderRow();
		act(() => swipe(main(), 90));
		expect(onDelete).toHaveBeenCalledTimes(1);
		expect(document.querySelector(".swipe-row-delete--full")).toBeNull();
	});

	it("a swipe iOS interrupts keeps the row, however far it went", () => {
		const { onDelete } = renderRow();
		fireEvent.touchStart(main(), { touches: [{ clientX: 300, clientY: 100 }] });
		fireEvent.touchMove(main(), { touches: [{ clientX: 80, clientY: 101 }] });
		fireEvent.touchCancel(main(), { touches: [] });
		expect(onDelete).not.toHaveBeenCalled();
		expect(swipeDelete()).toHaveAttribute("aria-hidden", "true");
	});

	it("pulling back before letting go keeps the row", () => {
		const { onDelete } = renderRow();
		swipe(main(), 90, 200);
		expect(onDelete).not.toHaveBeenCalled();
		expect(swipeDelete()).not.toHaveClass("swipe-row-delete--full");
	});
});
