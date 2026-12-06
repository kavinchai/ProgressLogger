import { beforeEach, describe, expect, it } from "vitest";
import useAuthStore from "../store/authStore";

beforeEach(() => {
	useAuthStore.setState({ authenticated: false, username: null });
});

describe("authStore", () => {
	it("starts with no authentication", () => {
		const { authenticated, username } = useAuthStore.getState();
		expect(authenticated).toBe(false);
		expect(username).toBeNull();
	});

	it("login sets authenticated and username", () => {
		useAuthStore.getState().login("alice");
		const { authenticated, username } = useAuthStore.getState();
		expect(authenticated).toBe(true);
		expect(username).toBe("alice");
	});

	it("logout clears authenticated and username", () => {
		useAuthStore.getState().login("alice");
		useAuthStore.getState().logout();
		const { authenticated, username } = useAuthStore.getState();
		expect(authenticated).toBe(false);
		expect(username).toBeNull();
	});
});

describe("authStore — fresh sign-in", () => {
	beforeEach(() => {
		useAuthStore.setState({ justSignedIn: false });
		localStorage.clear();
	});

	it("signIn signs in and marks it as a fresh sign-in until finishSignIn", () => {
		useAuthStore.getState().signIn("alice");
		expect(useAuthStore.getState()).toMatchObject({
			authenticated: true,
			username: "alice",
			justSignedIn: true,
		});
		useAuthStore.getState().finishSignIn();
		expect(useAuthStore.getState().justSignedIn).toBe(false);
		expect(useAuthStore.getState().authenticated).toBe(true);
	});

	it("doesn't save the fresh sign-in, so reopening the app skips the loading screen", () => {
		useAuthStore.getState().signIn("alice");
		const saved = JSON.parse(localStorage.getItem("progresslog-auth")).state;
		expect(saved).toEqual({ authenticated: true, username: "alice" });
	});

	it("login (e.g. after a username change) isn't a fresh sign-in", () => {
		useAuthStore.getState().login("alice");
		expect(useAuthStore.getState().justSignedIn).toBe(false);
	});
});
