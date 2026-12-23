import { Component } from "react";
import { useLocation } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { PageHeader } from "./ios/Ios";
import useTheme from "../hooks/useTheme";
import { reportCrash } from "../utils/crashReport";
import "./ErrorBoundary.css";

/**
 * Shows "Something Went Wrong" in place of whatever crashed inside it, and
 * sends a crash report. With `page` (its name) and `pathname` it stands in for
 * that page, and going to another one clears it.
 */
export default class ErrorBoundary extends Component {
	state = { crashed: false, pathname: undefined };

	static getDerivedStateFromError() {
		return { crashed: true };
	}

	static getDerivedStateFromProps({ pathname }, state) {
		return pathname === state.pathname ? null : { crashed: false, pathname };
	}

	componentDidCatch(error) {
		reportCrash(error, this.props.page ?? "App");
	}

	render() {
		const { page, children } = this.props;
		if (!this.state.crashed) return children;
		return <CrashScreen page={page} />;
	}
}

function CrashScreen({ page }) {
	// A crash as the app opens comes before anything else applied the theme.
	useTheme();
	return (
		<div className={page ? "page crash" : "crash crash--app"}>
			{page && <PageHeader title={page} />}
			<div className="crash-body" role="alert">
				<span className="crash-icon">
					<TriangleAlert size={30} aria-hidden="true" />
				</span>
				<h2 className="crash-title">Something Went Wrong</h2>
				<p className="crash-text">
					{page
						? "This page couldn’t load. Everything you’ve saved is safe, and the other tabs still work."
						: "Everything you’ve saved is safe. Reload to keep going."}
				</p>
				<button
					type="button"
					className="btn btn-primary crash-reload"
					onClick={() => window.location.reload()}
				>
					Reload
				</button>
			</div>
		</div>
	);
}

/** "/history/weekly" → "History", "/claude-setup" → "Claude Setup". */
const pageName = (pathname) =>
	pathname
		.split("/")[1]
		.split("-")
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ") || "Today";

/** Around the pages, inside the tab bar: a page that crashes leaves the rest. */
export function PageBoundary({ children }) {
	const { pathname } = useLocation();
	return (
		<ErrorBoundary page={pageName(pathname)} pathname={pathname}>
			{children}
		</ErrorBoundary>
	);
}
