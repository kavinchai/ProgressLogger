// Date object → 'YYYY-MM-DD'
export function localDateStr(date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// 'YYYY-MM-DD' → 'M/D'  (charts in Strength, Nutrition)
export function formatDate(iso) {
	if (!iso) return "";
	const [, m, d] = iso.split("-");
	return `${parseInt(m)}/${parseInt(d)}`;
}

// 'YYYY-MM-DD' → 'M/D/YY'  (TotalStats)
export function formatDateShort(iso) {
	const [y, m, d] = iso.split("-");
	return `${parseInt(m)}/${parseInt(d)}/${y.slice(2)}`;
}

// 'YYYY-MM-DD' → 'Mon, Nov 2'  (Today page header)
export function formatDayLabel(iso) {
	const [, m, d] = iso.split("-");
	const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
	const months = [
		"Jan",
		"Feb",
		"Mar",
		"Apr",
		"May",
		"Jun",
		"Jul",
		"Aug",
		"Sep",
		"Oct",
		"Nov",
		"Dec",
	];
	const day = days[new Date(iso + "T12:00:00").getDay()];
	return `${day}, ${months[parseInt(m) - 1]} ${parseInt(d)}`;
}

// 'YYYY-MM-DD' moved by n days (negative = earlier)
export function addDays(iso, n) {
	const [y, m, d] = iso.split("-").map(Number);
	return localDateStr(new Date(y, m - 1, d + n));
}

// 'YYYY-MM-DD' → 'Mon M/D'  (WeeklyStats chart labels and table)
export function shortDate(iso) {
	const [, m, d] = iso.split("-");
	const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
	const day = names[new Date(iso + "T12:00:00").getDay()];
	return `${day} ${parseInt(m)}/${parseInt(d)}`;
}

// Average of non-null numbers → toFixed(1) string, or null if no valid values
export function avg(nums) {
	const valid = nums.filter((n) => n != null);
	if (!valid.length) return null;
	return (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1);
}

// Returns the 7 dates of the current calendar week (Sunday → Saturday) as 'YYYY-MM-DD' strings.
export function getCurrentWeek() {
	return getWeek(0);
}

// Same as getCurrentWeek, shifted by `offset` weeks (-1 = last week).
export function getWeek(offset = 0, today = new Date()) {
	const sunday = new Date(today);
	sunday.setDate(today.getDate() - today.getDay() + offset * 7);
	const days = [];
	for (let i = 0; i < 7; i++) {
		const d = new Date(sunday);
		d.setDate(sunday.getDate() + i);
		days.push(localDateStr(d));
	}
	return days;
}
