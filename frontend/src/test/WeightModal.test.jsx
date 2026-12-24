import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WeightModal from "../components/WeightModal";
import { localDateStr } from "../utils/date";

vi.mock("../api", () => ({ default: { post: vi.fn() } }));
vi.mock("../components/Modal.css", () => ({}));
vi.mock("../native/haptics", () => ({
	tapSuccess: vi.fn(),
	tapDelete: vi.fn(),
}));

import api from "../api";
import { tapSuccess } from "../native/haptics";
import useUnitStore from "../store/unitStore";

const onClose = vi.fn();
const onSaved = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
});

// WeightModal's labels have no htmlFor, so we query by role/display value.
// type="number" inputs have ARIA role "spinbutton".

describe("WeightModal — new entry", () => {
	it('renders "Log Weight" title', () => {
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByText(/Log Weight/)).toBeInTheDocument();
	});

	it("has no date field: it logs for the day it was opened from", () => {
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.queryByLabelText("Date")).toBeNull();
	});

	it("with no day given it logs for today", async () => {
		api.post.mockResolvedValue({});
		render(<WeightModal onClose={onClose} onSaved={onSaved} />);
		await userEvent.type(screen.getByRole("spinbutton"), "180");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(api.post).toHaveBeenCalledWith("/weight", {
			logDate: localDateStr(new Date()),
			weightLbs: 180,
		});
	});

	it("closing with Esc (like swiping down or tapping outside) saves what was typed", async () => {
		api.post.mockResolvedValue({});
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "181");
		fireEvent.keyDown(document, { key: "Escape" });

		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(api.post).toHaveBeenCalledWith("/weight", {
			logDate: "2026-01-05",
			weightLbs: 181,
		});
	});

	it("weight field starts empty", () => {
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByRole("spinbutton").value).toBe("");
	});

	it("Done with nothing typed closes without saving", async () => {
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(api.post).not.toHaveBeenCalled();
	});

	it("successful submit POSTs to /weight with prefilled date, calls onSaved and onClose", async () => {
		api.post.mockResolvedValue({});

		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "185.5");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/weight", {
				logDate: "2026-01-05",
				weightLbs: 185.5,
			});
			expect(onSaved).toHaveBeenCalledTimes(1);
			expect(onClose).toHaveBeenCalledTimes(1);
		});
	});

	it("shows error message on failed submit", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Duplicate entry" } },
		});

		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "180");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() =>
			expect(screen.getByText(/duplicate entry/i)).toBeInTheDocument(),
		);
		expect(onSaved).not.toHaveBeenCalled();
	});

	it("tapping out of the field saves the weight and keeps the sheet open", async () => {
		api.post.mockResolvedValue({});
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "180");
		await userEvent.click(document.body);

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/weight", {
				logDate: "2026-01-05",
				weightLbs: 180,
			}),
		);
		expect(onSaved).toHaveBeenCalledTimes(1);
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("WeightModal — editing existing entry", () => {
	const existing = { id: 1, logDate: "2026-01-03", weightLbs: 175.2 };

	it('renders "Edit Weight" title', () => {
		render(
			<WeightModal existing={existing} onClose={onClose} onSaved={onSaved} />,
		);
		expect(screen.getByText(/Edit Weight/)).toBeInTheDocument();
	});

	it("opens ready to type over the saved weight", async () => {
		const user = userEvent.setup(); // before it opens, to see it selected
		render(
			<WeightModal existing={existing} onClose={onClose} onSaved={onSaved} />,
		);
		await user.keyboard("174.8");
		expect(screen.getByRole("spinbutton")).toHaveValue(174.8);
	});

	it("pre-fills the weight and keeps the entry's own day", async () => {
		api.post.mockResolvedValue({});
		render(
			<WeightModal existing={existing} onClose={onClose} onSaved={onSaved} />,
		);
		expect(screen.getByRole("spinbutton").value).toBe("175.2");
		await userEvent.clear(screen.getByRole("spinbutton"));
		await userEvent.type(screen.getByRole("spinbutton"), "174.8");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/weight", {
				logDate: "2026-01-03",
				weightLbs: 174.8,
			}),
		);
	});
});

describe("WeightModal — double submit", () => {
	it("sends one request when the form is submitted again while saving", async () => {
		api.post.mockReturnValue(new Promise(() => {}));
		const { container } = render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		fireEvent.change(screen.getByRole("spinbutton"), {
			target: { value: "180" },
		});
		const form = container.querySelector("form");
		fireEvent.submit(form);
		fireEvent.submit(form);
		await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
		await new Promise((r) => setTimeout(r, 0));
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe("WeightModal — labels", () => {
	it("ties the Weight label to its input", () => {
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		expect(screen.getByLabelText(/^weight/i)).toHaveAttribute("type", "number");
	});
});

describe("WeightModal — haptics", () => {
	it("gives a success tap when the weight saves", async () => {
		api.post.mockResolvedValue({});
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "185.5");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(tapSuccess).toHaveBeenCalledTimes(1));
	});

	it("gives no tap when the save fails", async () => {
		api.post.mockRejectedValue({ response: { data: { message: "Bad" } } });
		render(
			<WeightModal
				prefillDate="2026-01-05"
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "185.5");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await screen.findByText("Bad");
		expect(tapSuccess).not.toHaveBeenCalled();
	});
});

describe("WeightModal — in kg", () => {
	afterEach(() => useUnitStore.setState({ unit: "lbs" }));

	it("changing the weight and then putting it back saves the exact lbs", async () => {
		useUnitStore.setState({ unit: "kg" });
		api.post.mockResolvedValue({});
		render(
			<WeightModal
				existing={{ logDate: "2026-01-05", weightLbs: 180 }}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		const input = screen.getByRole("spinbutton");
		expect(input).toHaveValue(81.6);
		await userEvent.clear(input);
		await userEvent.type(input, "82");
		await userEvent.tab();
		await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
		await userEvent.clear(input);
		await userEvent.type(input, "81.6");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
		expect(api.post).toHaveBeenLastCalledWith("/weight", {
			logDate: "2026-01-05",
			weightLbs: 180,
		});
	});
});

describe("WeightModal — a weigh-in that looks like a typo", () => {
	it("asks before saving one far from your last, and Use fixes it", async () => {
		api.post.mockResolvedValue({});
		render(
			<WeightModal
				prefillDate="2026-01-05"
				weights={[{ logDate: "2026-01-02", weightLbs: 180.5 }]}
				onClose={onClose}
				onSaved={onSaved}
			/>,
		);
		await userEvent.type(screen.getByRole("spinbutton"), "18.05");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Your last weigh-in was 180.5 lbs",
		);
		expect(api.post).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
		await userEvent.click(
			screen.getByRole("button", { name: "Use 180.5 lbs" }),
		);
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.post).toHaveBeenLastCalledWith("/weight", {
			logDate: "2026-01-05",
			weightLbs: 180.5,
		});
	});
});
