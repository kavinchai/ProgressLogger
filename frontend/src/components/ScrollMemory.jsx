import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

const positions = new Map(); // pathname -> how far down you'd scrolled

/**
 * Each page remembers how far down you'd scrolled: going back to a tab puts
 * you where you left it, and a page you haven't opened yet starts at the top.
 */
export default function ScrollMemory() {
	const { pathname } = useLocation();
	useLayoutEffect(() => {
		document.documentElement.scrollTop = positions.get(pathname) ?? 0;
		const save = () => positions.set(pathname, window.scrollY);
		window.addEventListener("scroll", save, { passive: true });
		return () => window.removeEventListener("scroll", save);
	}, [pathname]);
	return null;
}
