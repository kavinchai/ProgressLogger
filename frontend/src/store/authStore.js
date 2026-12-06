import { create } from "zustand";
import { persist } from "zustand/middleware";

const useAuthStore = create(
	persist(
		(set) => ({
			authenticated: false,
			username: null,
			// True from signing in on the Login page until all the data is
			// saved offline (the loading screen shows meanwhile). Not saved, so
			// reopening the app goes straight in.
			justSignedIn: false,

			login: (username) =>
				set({ authenticated: true, username, justSignedIn: false }),
			signIn: (username) =>
				set({ authenticated: true, username, justSignedIn: true }),
			finishSignIn: () => set({ justSignedIn: false }),
			logout: () =>
				set({ authenticated: false, username: null, justSignedIn: false }),
		}),
		{
			name: "progresslog-auth",
			partialize: ({ authenticated, username }) => ({
				authenticated,
				username,
			}),
		},
	),
);

export default useAuthStore;
