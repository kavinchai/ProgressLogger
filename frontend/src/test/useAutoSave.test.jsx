import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import useAutoSave from "../hooks/useAutoSave";

// A sheet with one field: saves once it's a number, like the weight sheet.
function Sheet({ save, onClose, initial = "" }) {
	const [value, setValue] = useState(initial);
	const { flush, close, error } = useAutoSave({
		values: value,
		ready: value !== "",
		save,
		onClose,
	});
	return (
		<form onBlur={flush}>
			{error && <p role="alert">{error}</p>}
			<input
				aria-label="Weight"
				value={value}
				onChange={(e) => setValue(e.target.value)}
			/>
			<input aria-label="Other" />
			<button type="button" onClick={close}>
				Done
			</button>
		</form>
	);
}

function setup(props = {}) {
	const save = props.save ?? vi.fn().mockResolvedValue();
	const onClose = vi.fn();
	render(<Sheet save={save} onClose={onClose} initial={props.initial} />);
	return { save, onClose };
}

describe("useAutoSave", () => {
	it("saves when you leave a field you changed, and keeps the sheet open", async () => {
		const { save, onClose } = setup();
		await userEvent.type(screen.getByLabelText("Weight"), "180");
		expect(save).not.toHaveBeenCalled();

		await userEvent.click(screen.getByLabelText("Other"));

		await waitFor(() => expect(save).toHaveBeenCalledWith("180"));
		expect(onClose).not.toHaveBeenCalled();
	});

	it("doesn't save when nothing changed or the entry isn't complete", async () => {
		const { save, onClose } = setup({ initial: "" });
		await userEvent.click(screen.getByLabelText("Weight"));
		await userEvent.click(screen.getByLabelText("Other"));
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(save).not.toHaveBeenCalled();
	});

	it("Done saves what you typed once, then closes", async () => {
		const { save, onClose } = setup();
		await userEvent.type(screen.getByLabelText("Weight"), "181");
		// Tapping Done also takes focus out of the field.
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(save).toHaveBeenCalledTimes(1);
		expect(save).toHaveBeenCalledWith("181");
	});

	it("saves once when you leave the field again while the first save is still going", async () => {
		const save = vi.fn(() => new Promise(() => {}));
		setup({ save });
		await userEvent.type(screen.getByLabelText("Weight"), "180");
		await userEvent.click(screen.getByLabelText("Other"));
		await userEvent.click(screen.getByLabelText("Weight"));
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
	});

	it("when a save fails, shows why and stays open", async () => {
		const save = vi
			.fn()
			.mockRejectedValue({ response: { data: { message: "Server down" } } });
		const { onClose } = setup({ save });
		await userEvent.type(screen.getByLabelText("Weight"), "182");
		await userEvent.click(screen.getByRole("button", { name: "Done" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Server down");
		expect(onClose).not.toHaveBeenCalled();
	});
});
