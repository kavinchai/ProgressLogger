import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { installPressEffects } from "../utils/press";

// jsdom has no layout, so give every element a 100×40 box at (0, 0).
const RECT = {
	left: 0,
	top: 0,
	right: 100,
	bottom: 40,
	width: 100,
	height: 40,
};

let uninstall;
let button;
const pressed = (el = button) => el.hasAttribute("data-pressed");
const down = (el, x = 50, y = 20) =>
	el.dispatchEvent(
		new MouseEvent("pointerdown", {
			bubbles: true,
			clientX: x,
			clientY: y,
			button: 0,
		}),
	);
const move = (x, y) =>
	window.dispatchEvent(
		new MouseEvent("pointermove", { clientX: x, clientY: y }),
	);
const up = (x = 50, y = 20) =>
	window.dispatchEvent(new MouseEvent("pointerup", { clientX: x, clientY: y }));

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(RECT);
	document.body.innerHTML = `
		<button id="b"><span id="label">Save</span></button>
		<button id="off" disabled>Off</button>
		<div class="ios-swipe"><button id="day">9</button></div>
		<p id="text">plain text</p>`;
	button = document.getElementById("b");
	uninstall = installPressEffects();
});

afterEach(() => {
	uninstall();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("press effects", () => {
	it("presses a control as soon as it's touched, even from its label", () => {
		down(document.getElementById("label"));
		expect(pressed()).toBe(true);
		up();
		expect(pressed()).toBe(false);
	});

	it("leaves disabled controls and plain text alone", () => {
		down(document.getElementById("off"));
		expect(pressed(document.getElementById("off"))).toBe(false);
		down(document.getElementById("text"));
		expect(document.querySelector("[data-pressed]")).toBeNull();
	});

	it("lets go when the finger slides off, and the tap doesn't fire", () => {
		const onClick = vi.fn();
		button.addEventListener("click", onClick);
		down(button);
		move(200, 20);
		expect(pressed()).toBe(false);
		up(200, 20);
		button.click();
		expect(onClick).not.toHaveBeenCalled();
	});

	it("presses again if the finger slides back on before lifting", () => {
		const onClick = vi.fn();
		button.addEventListener("click", onClick);
		down(button);
		move(200, 20);
		move(60, 20);
		expect(pressed()).toBe(true);
		up();
		button.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("allows a little wobble just outside the edge", () => {
		down(button);
		move(110, 20);
		expect(pressed()).toBe(true);
	});

	it("lets go when the page starts scrolling (pointercancel)", () => {
		down(button);
		window.dispatchEvent(new Event("pointercancel"));
		expect(pressed()).toBe(false);
	});

	it("lets go when a day is dragged with the page it sits on", () => {
		const day = document.getElementById("day");
		down(day);
		move(70, 20);
		expect(pressed(day)).toBe(false);
	});

	it("a later click isn't swallowed by an earlier cancelled press", () => {
		const onClick = vi.fn();
		button.addEventListener("click", onClick);
		down(button);
		move(200, 20);
		up(200, 20);
		vi.runAllTimers();
		button.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("a quick tap on a phone still fires, and shows the press", () => {
		const onClick = vi.fn();
		button.addEventListener("click", onClick);
		const touch = new MouseEvent("pointerdown", {
			bubbles: true,
			clientX: 50,
			clientY: 20,
			button: 0,
		});
		Object.defineProperty(touch, "pointerType", { value: "touch" });
		button.dispatchEvent(touch);
		expect(pressed()).toBe(false); // waits a beat in case it's a scroll
		up();
		expect(pressed()).toBe(true);
		button.click();
		expect(onClick).toHaveBeenCalledTimes(1);
		vi.runAllTimers();
		expect(pressed()).toBe(false);
	});

	it("a second quick tap isn't cut short by the first one's timer", () => {
		const touchDown = () => {
			const e = new MouseEvent("pointerdown", {
				bubbles: true,
				clientX: 50,
				clientY: 20,
				button: 0,
			});
			Object.defineProperty(e, "pointerType", { value: "touch" });
			button.dispatchEvent(e);
		};
		touchDown();
		up();
		vi.advanceTimersByTime(50);
		touchDown();
		vi.advanceTimersByTime(70); // past the first tap's 90ms
		expect(pressed()).toBe(true);
	});

	it("ignores right-clicks and aria-disabled controls, presses links", () => {
		document.body.insertAdjacentHTML(
			"beforeend",
			'<div role="button" id="ad" aria-disabled="true">x</div><a id="ln" href="/x">Go</a>',
		);
		button.dispatchEvent(
			new MouseEvent("pointerdown", { bubbles: true, button: 2 }),
		);
		expect(pressed()).toBe(false);
		down(document.getElementById("ad"));
		expect(pressed(document.getElementById("ad"))).toBe(false);
		down(document.getElementById("ln"));
		expect(pressed(document.getElementById("ln"))).toBe(true);
	});

	it("stops pressing once uninstalled", () => {
		uninstall();
		down(button);
		expect(pressed()).toBe(false);
		uninstall = () => {};
	});

	describe("the spring", () => {
		let animateSpy;
		beforeEach(() => {
			animateSpy = vi.fn(() => ({ cancel: vi.fn() }));
			Element.prototype.animate = animateSpy;
		});
		afterEach(() => {
			delete Element.prototype.animate;
			delete window.matchMedia;
		});
		const target = () => animateSpy.mock.calls.at(-1)[0][1];

		it("buttons shrink to 0.96 and dim to 0.85", () => {
			down(button);
			expect(target()).toEqual({ scale: "0.96", opacity: "0.85" });
		});

		it("cards shrink to 0.97", () => {
			document.body.insertAdjacentHTML(
				"beforeend",
				'<button class="volume-card" id="card">c</button>',
			);
			down(document.getElementById("card"));
			expect(target().scale).toBe("0.97");
		});

		it("list rows and switches don't shrink (CSS greys or stretches them)", () => {
			document.body.insertAdjacentHTML(
				"beforeend",
				'<button class="ios-row--button" id="row">r</button><button role="switch" id="sw"></button>',
			);
			down(document.getElementById("row"));
			up();
			down(document.getElementById("sw"));
			expect(animateSpy).not.toHaveBeenCalled();
			expect(pressed(document.getElementById("sw"))).toBe(true);
		});

		it("with Reduce Motion it only dims", () => {
			window.matchMedia = () => ({ matches: true });
			down(button);
			expect(target()).toEqual({ scale: "1", opacity: "0.85" });
		});
	});
});
