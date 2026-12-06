import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import Login from "../pages/Login";
import useAuthStore from "../store/authStore";

vi.mock("../api", () => ({
	default: { post: vi.fn() },
}));
vi.mock("../pages/Login.css", () => ({}));

// Sign in with Apple is iPhone-app only — off unless a test turns it on.
const apple = vi.hoisted(() => ({ available: false }));
vi.mock("../native/appleSignIn", () => ({
	isAppleSignInAvailable: () => apple.available,
	signInWithApple: vi.fn(),
}));

import api from "../api";
import { signInWithApple } from "../native/appleSignIn";

beforeEach(() => {
	vi.clearAllMocks();
	useAuthStore.setState({ authenticated: false, username: null });
});

function renderLogin(path = "/login") {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<Login />
		</MemoryRouter>,
	);
}

// ── Login mode ────────────────────────────────────────────────────────────────

describe("Login — login mode", () => {
	it("renders username and password fields", () => {
		renderLogin();
		expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
		expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
	});

	it("stops phones from capitalizing or autocorrecting the username", () => {
		renderLogin();
		const input = screen.getByLabelText(/username/i);
		expect(input).toHaveAttribute("autocapitalize", "none");
		expect(input).toHaveAttribute("autocorrect", "off");
		expect(input).toHaveAttribute("spellcheck", "false");
	});

	it("links to the privacy policy", () => {
		renderLogin();
		expect(
			screen.getByRole("link", { name: /privacy policy/i }),
		).toHaveAttribute("href", "/privacy");
	});

	it("links to Forgot password when signing in, not when signing up", async () => {
		renderLogin();
		expect(
			screen.getByRole("link", { name: /forgot password/i }),
		).toHaveAttribute("href", "/forgot-password");

		await userEvent.click(screen.getByRole("button", { name: /sign up/i }));
		expect(
			screen.queryByRole("link", { name: /forgot password/i }),
		).not.toBeInTheDocument();
	});

	it("after a password reset, shows a notice and fills in the username", () => {
		render(
			<MemoryRouter
				initialEntries={[
					{
						pathname: "/login",
						state: {
							notice: "Password reset. Sign in with your new password.",
							username: "alex",
						},
					},
				]}
			>
				<Login />
			</MemoryRouter>,
		);
		expect(screen.getByRole("status")).toHaveTextContent(
			"Password reset. Sign in with your new password.",
		);
		expect(screen.getByLabelText(/username/i)).toHaveValue("alex");
	});

	it("does NOT render an email field in login mode", () => {
		renderLogin();
		expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
	});

	it("renders a Sign In button", () => {
		renderLogin();
		expect(
			screen.getByRole("button", { name: /sign in/i }),
		).toBeInTheDocument();
	});

	it("calls login and stores authenticated state on success", async () => {
		api.post.mockResolvedValue({ data: { username: "alice" } });

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "secret");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() => {
			expect(useAuthStore.getState().authenticated).toBe(true);
			expect(useAuthStore.getState().username).toBe("alice");
		});
	});

	it("calls /auth/login endpoint on submit", async () => {
		api.post.mockResolvedValue({ data: { username: "alice" } });

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "secret");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/auth/login", {
				username: "alice",
				password: "secret",
				rememberMe: true,
			}),
		);
	});

	it("shows error message on failed login", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Bad credentials" } },
		});

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "wrong");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() => {
			expect(screen.getByText(/bad credentials/i)).toBeInTheDocument();
		});
	});

	it("shows HTTP status error message when no message in response", async () => {
		api.post.mockRejectedValue({ response: { status: 500 } });

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "pass");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() => {
			expect(screen.getByText(/HTTP 500/i)).toBeInTheDocument();
		});
	});

	it("shows fallback error when response has no message", async () => {
		api.post.mockRejectedValue({});

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "pass");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() => {
			expect(
				screen.getByText(/invalid username or password/i),
			).toBeInTheDocument();
		});
	});
});

// ── Signup mode ───────────────────────────────────────────────────────────────

describe("Login — signup mode", () => {
	async function switchToSignup() {
		renderLogin();
		await userEvent.click(
			screen.getByRole("button", { name: /don't have an account/i }),
		);
	}

	it('clicking "sign up" link shows the email field', async () => {
		await switchToSignup();
		expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
	});

	it("renders a Create Account submit button in signup mode", async () => {
		await switchToSignup();
		expect(
			screen.getByRole("button", { name: /create account/i }),
		).toBeInTheDocument();
	});

	it("successful signup calls /auth/register with email and stores auth state", async () => {
		api.post.mockResolvedValue({ data: { username: "bob" } });

		await switchToSignup();
		await userEvent.type(screen.getByLabelText(/username/i), "bob");
		await userEvent.type(screen.getByLabelText(/email/i), "bob@example.com");
		await userEvent.type(screen.getByLabelText(/password/i), "pass123");
		await userEvent.click(
			screen.getByRole("button", { name: /create account/i }),
		);

		await waitFor(() => {
			expect(api.post).toHaveBeenCalledWith("/auth/register", {
				username: "bob",
				password: "pass123",
				email: "bob@example.com",
				rememberMe: true,
			});
			expect(useAuthStore.getState().authenticated).toBe(true);
			expect(useAuthStore.getState().username).toBe("bob");
		});
	});

	it("failed signup shows the server error message", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Username already taken" } },
		});

		await switchToSignup();
		await userEvent.type(screen.getByLabelText(/username/i), "bob");
		await userEvent.type(screen.getByLabelText(/email/i), "bob@example.com");
		await userEvent.type(screen.getByLabelText(/password/i), "pass123");
		await userEvent.click(
			screen.getByRole("button", { name: /create account/i }),
		);

		await waitFor(() => {
			expect(screen.getByText(/username already taken/i)).toBeInTheDocument();
		});
	});

	it("failed signup with HTTP status shows registration error", async () => {
		api.post.mockRejectedValue({ response: { status: 409 } });

		await switchToSignup();
		await userEvent.type(screen.getByLabelText(/username/i), "bob");
		await userEvent.type(screen.getByLabelText(/email/i), "bob@example.com");
		await userEvent.type(screen.getByLabelText(/password/i), "pass");
		await userEvent.click(
			screen.getByRole("button", { name: /create account/i }),
		);

		await waitFor(() => {
			expect(
				screen.getByText(/registration failed.*HTTP 409/i),
			).toBeInTheDocument();
		});
	});

	it("failed signup with no response shows fallback error", async () => {
		api.post.mockRejectedValue({});

		await switchToSignup();
		await userEvent.type(screen.getByLabelText(/username/i), "bob");
		await userEvent.type(screen.getByLabelText(/email/i), "bob@test.com");
		await userEvent.type(screen.getByLabelText(/password/i), "pass");
		await userEvent.click(
			screen.getByRole("button", { name: /create account/i }),
		);

		await waitFor(() => {
			expect(screen.getByText(/registration failed/i)).toBeInTheDocument();
		});
	});

	it("switching back to login mode removes email field", async () => {
		await switchToSignup();
		expect(screen.getByLabelText(/email/i)).toBeInTheDocument();

		await userEvent.click(
			screen.getByRole("button", { name: /already have an account.*sign in/i }),
		);
		expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
	});

	it("switching mode clears existing error", async () => {
		api.post.mockRejectedValue({
			response: { data: { message: "Bad credentials" } },
		});

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "wrong");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
		await waitFor(() =>
			expect(screen.getByText(/bad credentials/i)).toBeInTheDocument(),
		);

		// Switch to signup — error should be gone
		await userEvent.click(
			screen.getByRole("button", { name: /don't have an account/i }),
		);
		expect(screen.queryByText(/bad credentials/i)).not.toBeInTheDocument();
	});

	it("opens directly in signup mode when ?mode=signup is in the URL", () => {
		renderLogin("/login?mode=signup");
		expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /create account/i }),
		).toBeInTheDocument();
	});
});

describe("Login — double submit", () => {
	it("sends one request when the form is submitted again while signing in", () => {
		api.post.mockReturnValue(new Promise(() => {}));
		const { container } = renderLogin();
		fireEvent.change(screen.getByLabelText(/username/i), {
			target: { value: "alice" },
		});
		fireEvent.change(screen.getByLabelText(/password/i), {
			target: { value: "test-pass" },
		});
		const form = container.querySelector("form");
		fireEvent.submit(form);
		fireEvent.submit(form);
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe("Login — keep me signed in", () => {
	it("shows a Keep me signed in checkbox, ticked by default", () => {
		renderLogin();
		expect(
			screen.getByRole("checkbox", { name: /keep me signed in/i }),
		).toBeChecked();
	});

	it("sends rememberMe: false when the box is unticked", async () => {
		api.post.mockResolvedValue({ data: { username: "alice" } });

		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "secret");
		await userEvent.click(
			screen.getByRole("checkbox", { name: /keep me signed in/i }),
		);
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/auth/login", {
				username: "alice",
				password: "secret",
				rememberMe: false,
			}),
		);
	});

	it("shows the checkbox when creating an account too", async () => {
		renderLogin("/login?mode=signup");
		expect(
			screen.getByRole("checkbox", { name: /keep me signed in/i }),
		).toBeChecked();
	});
});

// ── Sign in with Apple (iPhone app) ──────────────────────────────────────────

describe("Login — Sign in with Apple", () => {
	const CREDS = {
		identityToken: "id-token",
		authorizationCode: "auth-code",
		givenName: "Kav",
		email: "",
	};

	beforeEach(() => {
		apple.available = true;
	});

	afterEach(() => {
		apple.available = false;
	});

	const appleButton = () =>
		screen.getByRole("button", { name: /sign in with apple/i });

	it("isn't shown on the website", () => {
		apple.available = false;
		renderLogin();
		expect(
			screen.queryByRole("button", { name: /with apple/i }),
		).not.toBeInTheDocument();
	});

	it("is shown above the username form in the iPhone app", () => {
		renderLogin();
		expect(appleButton()).toBeInTheDocument();
	});

	it("says Sign up with Apple when creating an account", () => {
		renderLogin("/login?mode=signup");
		expect(
			screen.getByRole("button", { name: /sign up with apple/i }),
		).toBeInTheDocument();
	});

	it("signs straight in when the Apple ID has an account", async () => {
		signInWithApple.mockResolvedValue(CREDS);
		api.post.mockResolvedValue({
			data: { username: "kav", needsUsername: false },
		});
		renderLogin();

		await userEvent.click(appleButton());

		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/auth/apple", {
				identityToken: "id-token",
				authorizationCode: "auth-code",
				rememberMe: true,
			}),
		);
		await waitFor(() => expect(useAuthStore.getState().username).toBe("kav"));
	});

	it("asks a new Apple ID for a username, then creates the account", async () => {
		signInWithApple.mockResolvedValue(CREDS);
		api.post.mockResolvedValueOnce({ data: { needsUsername: true } });
		api.post.mockResolvedValueOnce({
			data: { username: "kavlifts", needsUsername: false },
		});
		renderLogin();

		await userEvent.click(appleButton());

		const input = await screen.findByLabelText(/^username$/i);
		expect(
			screen.getByRole("heading", { name: /pick a username/i }),
		).toBeInTheDocument();
		expect(input).toHaveValue("kav");
		expect(input).toHaveAttribute("autocapitalize", "none");
		await userEvent.clear(input);
		await userEvent.type(input, "kavlifts");
		await userEvent.click(screen.getByRole("button", { name: /continue/i }));

		await waitFor(() =>
			expect(api.post).toHaveBeenLastCalledWith("/auth/apple/register", {
				identityToken: "id-token",
				authorizationCode: "auth-code",
				username: "kavlifts",
				rememberMe: true,
			}),
		);
		await waitFor(() =>
			expect(useAuthStore.getState().username).toBe("kavlifts"),
		);
	});

	it("shows the server's message when the username is taken", async () => {
		signInWithApple.mockResolvedValue(CREDS);
		api.post.mockResolvedValueOnce({ data: { needsUsername: true } });
		api.post.mockRejectedValueOnce({
			response: { status: 400, data: { message: "Username already taken." } },
		});
		renderLogin();

		await userEvent.click(appleButton());
		await screen.findByLabelText(/^username$/i);
		await userEvent.click(screen.getByRole("button", { name: /continue/i }));

		expect(
			await screen.findByText("Username already taken."),
		).toBeInTheDocument();
		expect(useAuthStore.getState().authenticated).toBe(false);
		expect(screen.getByRole("button", { name: /continue/i })).toBeEnabled();
	});

	it("goes back to sign in from the username screen", async () => {
		signInWithApple.mockResolvedValue(CREDS);
		api.post.mockResolvedValueOnce({ data: { needsUsername: true } });
		renderLogin();

		await userEvent.click(appleButton());
		await screen.findByLabelText(/^username$/i);
		await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

		expect(appleButton()).toBeInTheDocument();
		expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
	});

	it("does nothing when the person closes Apple's sheet", async () => {
		signInWithApple.mockResolvedValue(null);
		renderLogin();

		await userEvent.click(appleButton());

		expect(api.post).not.toHaveBeenCalled();
		expect(document.querySelector(".login-error")).toBeNull();
	});

	it("shows an error when Apple sign-in fails", async () => {
		signInWithApple.mockResolvedValue(CREDS);
		api.post.mockRejectedValue({
			response: {
				status: 400,
				data: {
					message: "Sign in with Apple couldn't be verified. Try again.",
				},
			},
		});
		renderLogin();

		await userEvent.click(appleButton());

		expect(
			await screen.findByText(
				"Sign in with Apple couldn't be verified. Try again.",
			),
		).toBeInTheDocument();
	});
});

describe("Login — fresh sign-in shows the data loading screen", () => {
	beforeEach(() => {
		useAuthStore.setState({ justSignedIn: false });
	});

	it("signing in with a password marks a fresh sign-in", async () => {
		api.post.mockResolvedValue({ data: { username: "alice" } });
		renderLogin();
		await userEvent.type(screen.getByLabelText(/username/i), "alice");
		await userEvent.type(screen.getByLabelText(/password/i), "secret");
		await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
		await waitFor(() =>
			expect(useAuthStore.getState().justSignedIn).toBe(true),
		);
	});

	it("creating an account marks a fresh sign-in", async () => {
		api.post.mockResolvedValue({ data: { username: "newbie" } });
		renderLogin("/login?mode=signup");
		await userEvent.type(screen.getByLabelText(/username/i), "newbie");
		await userEvent.type(screen.getByLabelText(/email/i), "n@example.com");
		await userEvent.type(screen.getByLabelText(/password/i), "secret123");
		await userEvent.click(
			screen.getByRole("button", { name: /create account/i }),
		);
		await waitFor(() =>
			expect(useAuthStore.getState().justSignedIn).toBe(true),
		);
	});

	it("signing in with Apple marks a fresh sign-in", async () => {
		apple.available = true;
		signInWithApple.mockResolvedValue({
			identityToken: "id-token",
			authorizationCode: "auth-code",
			givenName: "Kav",
			email: "",
		});
		api.post.mockResolvedValue({
			data: { username: "kav", needsUsername: false },
		});
		renderLogin();
		await userEvent.click(
			screen.getByRole("button", { name: /sign in with apple/i }),
		);
		await waitFor(() =>
			expect(useAuthStore.getState().justSignedIn).toBe(true),
		);
		apple.available = false;
	});
});
