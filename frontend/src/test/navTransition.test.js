import { describe, expect, it, vi, afterEach } from "vitest";
import { navTransition } from "../utils/navTransition";

afterEach(() => {
	delete document.startViewTransition;
	delete document.documentElement.dataset.nav;
});

describe("navTransition", () => {
	it("a transition cut short by the next tap is ignored quietly", async () => {
		const skipped = () => {
			const p = Promise.reject(new DOMException("skipped", "AbortError"));
			p.catch(() => {}); // only the copy navTransition gets is checked
			return p.then(() => {});
		};
		document.startViewTransition = vi.fn((update) => {
			update();
			return {
				ready: skipped(),
				finished: Promise.resolve(),
				updateCallbackDone: Promise.resolve(),
			};
		});
		const update = vi.fn();
		navTransition("tab", update);
		expect(update).toHaveBeenCalledTimes(1);
		// An unhandled rejection here fails the run.
		await new Promise((r) => setTimeout(r, 0));
	});
});
