import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PageHeader } from "../components/ios/Ios";

vi.mock("../native/platform", () => ({ isIOSApp: () => false }));

// Puts the large title's bottom edge at `bottom` px from the top of the
// screen; the small bar is 44px tall.
function placeTitle(bottom, scrollY = 100) {
	window.scrollY = scrollY;
	vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
		function () {
			if (this.classList.contains("ios-compact-bar")) return { bottom: 44 };
			if (this.classList.contains("ios-large-title")) return { bottom };
			return { bottom: 0 };
		},
	);
	fireEvent.scroll(window);
}
const bar = () => document.querySelector(".ios-compact-bar");

afterEach(() => {
	vi.restoreAllMocks();
	window.scrollY = 0;
});

describe("PageHeader — collapsing title", () => {
	it("shows the small title bar once the large title scrolls under it", () => {
		render(<PageHeader title="Strength" />);
		placeTitle(120);
		expect(bar()).not.toHaveClass("is-shown");
		placeTitle(30);
		expect(bar()).toHaveClass("is-shown");
		expect(bar()).toHaveTextContent("Strength");
		placeTitle(80);
		expect(bar()).not.toHaveClass("is-shown");
	});

	it("brings the back button along on a detail screen", () => {
		const onBack = vi.fn();
		render(
			<PageHeader
				title="Bench Press"
				back={{ label: "Strength", onClick: onBack }}
			/>,
		);
		expect(screen.getAllByRole("button", { name: "Strength" })).toHaveLength(1);
		placeTitle(10);
		const backs = screen.getAllByRole("button", { name: "Strength" });
		expect(backs).toHaveLength(2);
		fireEvent.click(backs[1]);
		expect(onBack).toHaveBeenCalledTimes(1);
	});

	it("keeps the small title out of the reading order (the large one is read)", () => {
		render(<PageHeader title="Strength" />);
		placeTitle(10);
		expect(screen.getAllByRole("heading", { name: "Strength" })).toHaveLength(
			1,
		);
		expect(bar().querySelector(".ios-compact-title")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
	});

	it("isn't shown at the top of the page, even if a short title sits under it", () => {
		render(<PageHeader title="Wed, Dec 9" />);
		placeTitle(40, 0);
		expect(bar()).not.toHaveClass("is-shown");
	});
});
