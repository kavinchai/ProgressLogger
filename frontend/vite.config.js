import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
	plugins: [react()],
	// Source maps turn a crash report's lines back into file names
	// (utils/crashReport.js). They leave the code itself out.
	build: {
		sourcemap: "hidden",
		rollupOptions: { output: { sourcemapExcludeSources: true } },
	},
	test: {
		environment: "jsdom",
		globals: true,
		setupFiles: ["./src/test/setup.js"],
	},
	server: {
		port: 5173,
		proxy: {
			"/api": {
				target: "http://localhost:8080",
				changeOrigin: true,
			},
		},
	},
});
