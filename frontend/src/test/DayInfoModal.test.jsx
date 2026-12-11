import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DayInfoModal from "../components/DayInfoModal";

vi.mock("../api", () => ({ default: { post: vi.fn() } }));
vi.mock("../components/Modal.css", () => ({}));

import api from "../api";

const onClose = vi.fn();
const onSaved = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
});

describe("DayInfoModal — new entry", () => {
	it('default day type is "training"', () => {
		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByRole("combobox").value).toBe("training");
	});

	it("shows both training and rest options", () => {
		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(
			screen.getByRole("option", { name: "Training" }),
		).toBeInTheDocument();
		expect(screen.getByRole("option", { name: "Rest" })).toBeInTheDocument();
	});

	it("Done with nothing changed closes without saving", async () => {
		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(api.post).not.toHaveBeenCalled();
	});

	it("successful submit POSTs correct payload, calls onSaved and onClose", async () => {
		api.post.mockResolvedValue({});

		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.selectOptions(screen.getByRole("combobox"), "rest");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/nutrition", {
				logDate: "2026-01-05",
				dayType: "rest",
			});
			expect(onSaved).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	it("shows error on failed submit", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Already logged" } },
		});

		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.selectOptions(screen.getByRole("combobox"), "rest");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(screen.getByText(/already logged/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("DayInfoModal — editing existing entry", () => {
	const existing = { id: 7, logDate: "2026-01-04", dayType: "rest" };

	it("pre-fills day type from existing", () => {
		render(
			<DayInfoModal existing={existing} onClose={onClose} onSaved={onSaved} />,
		);
		expect(screen.getByRole("combobox").value).toBe("rest");
	});

	it("uses existing logDate when submitting", async () => {
		api.post.mockResolvedValue({});

		render(
			<DayInfoModal existing={existing} onClose={onClose} onSaved={onSaved} />,
		);
		await userEvent.selectOptions(screen.getByRole("combobox"), "training");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith(
				"/nutrition",
				expect.objectContaining({
					logDate: "2026-01-04",
				}),
			);
		});
	});
});

describe("DayInfoModal — double submit", () => {
	it("sends one request when the form is submitted again while saving", async () => {
		api.post.mockReturnValue(new Promise(() => {}));
		const { container } = render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={vi.fn()}
				onSaved={vi.fn()}
			/>,
		);
		fireEvent.change(screen.getByRole("combobox"), {
			target: { value: "rest" },
		});
		const form = container.querySelector("form");
		fireEvent.submit(form);
		fireEvent.submit(form);
		await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
		await new Promise((r) => setTimeout(r, 0));
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe("DayInfoModal — labels", () => {
	it("ties the Day Type label to its select", () => {
		render(
			<DayInfoModal
				prefillDate="2026-01-05"
				onClose={vi.fn()}
				onSaved={vi.fn()}
			/>,
		);
		expect(screen.getByLabelText("Day Type").tagName).toBe("SELECT");
	});
});
