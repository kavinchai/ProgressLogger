import React from "react";
import ReactDOM from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import { ToastProvider } from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";
import { isIOSApp } from "./native/platform";
import { installSpringTokens } from "./utils/spring";
import { installPressEffects } from "./utils/press";
import "./styles/variables.css";
import "./styles/global.css";

// Switches the iPhone app to Apple's system font (see variables.css).
if (isIOSApp()) document.documentElement.classList.add("ios-app");
// Exact spring curves for CSS, and press-in feedback on every control.
installSpringTokens();
installPressEffects();

ReactDOM.createRoot(document.getElementById("root")).render(
	<React.StrictMode>
		<ErrorBoundary>
			<ToastProvider>
				<App />
			</ToastProvider>
		</ErrorBoundary>
		<Analytics />
	</React.StrictMode>,
);
