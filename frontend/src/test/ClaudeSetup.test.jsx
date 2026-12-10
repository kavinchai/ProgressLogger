import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ClaudeSetup from "../pages/ClaudeSetup";

vi.mock("../api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

import api from "../api";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());

function renderSetup() {
	return render(
		<MemoryRouter>
			<ClaudeSetup />
		</MemoryRouter>,
	);
}

describe("ClaudeSetup", () => {
	it('puts your time zone in the MCP URL, so Claude\'s "today" is your today', async () => {
		vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
			timeZone: "America/New_York",
		});
		api.get.mockResolvedValue({ data: { apiKey: "ftk_abc" } });
		renderSetup();
		expect(await screen.findByDisplayValue(/apiKey=ftk_abc/)).toHaveValue(
			"https://gallant-forgiveness-production.up.railway.app/mcp?apiKey=ftk_abc&tz=America%2FNew_York",
		);
	});

	it("says so when a new API key can't be created", async () => {
		api.get.mockResolvedValue({ data: { apiKey: null } });
		api.post.mockRejectedValue({ response: { data: { message: "Nope" } } });
		renderSetup();
		(await screen.findByRole("button", { name: /generate/i })).click();
		await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Nope"));
	});
});
