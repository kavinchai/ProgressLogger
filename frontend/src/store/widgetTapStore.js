import { create } from "zustand";

// The sheet a tapped widget asked for, "meal" or "steps", until Today opens it.
const useWidgetTapStore = create(() => ({ sheet: null }));

export default useWidgetTapStore;
