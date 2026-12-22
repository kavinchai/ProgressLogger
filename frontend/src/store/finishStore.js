import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Whether today's workout is still going. `lastSetAt` is when sets were last
 * logged, until Finish Workout is tapped; `finishing` asks for the summary
 * (AchievementCelebration).
 */
const useFinishStore = create(
	persist(
		(set) => ({
			lastSetAt: null,
			finishing: false,
			setsLogged: () => set({ lastSetAt: Date.now() }),
			finish: () => set({ lastSetAt: null, finishing: true }),
			summaryShown: () => set({ lastSetAt: null, finishing: false }),
		}),
		{
			name: "progresslog-workout",
			partialize: ({ lastSetAt }) => ({ lastSetAt }),
		},
	),
);

export default useFinishStore;
