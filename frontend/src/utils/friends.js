const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

/** How long ago, iOS style: "just now", "5m", "2h", "3d", "2w". */
export function shortAgo(iso, now = Date.now()) {
	const minutes = Math.floor((now - new Date(iso).getTime()) / 60000);
	if (minutes < 1) return "just now";
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h`;
	const days = Math.floor(hours / 24);
	if (days < 7) return `${days}d`;
	return `${Math.floor(days / 7)}w`;
}

/** "2026-03-14" → "March 2026". */
export function monthYear(isoDate) {
	const [y, m] = isoDate.split("-").map(Number);
	return `${MONTHS[m - 1]} ${y}`;
}

/** An instant → "Dec 4", in the phone's time zone. */
export function monthDay(iso) {
	const d = new Date(iso);
	return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}
