import "@testing-library/jest-dom";
import { afterEach } from "vitest";

// useFetch shares one module-level cache; start every test with it empty.
// Imported lazily so this file doesn't load ../api before a test's vi.mock.
afterEach(async () => {
	const { clearFetchCache } = await import("../hooks/useFetch");
	clearFetchCache();
	const { clearSavedData } = await import("../utils/offlineCache");
	clearSavedData();
	localStorage.removeItem("progresslog-outbox:alice");
	const useNetworkStore = (await import("../store/networkStore")).default;
	useNetworkStore.setState({ offline: false });
});
