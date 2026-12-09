const DAY = 24 * 60 * 60 * 1000;

/** Round axis numbers (1, 2 or 5 × 10ⁿ apart) covering lo…hi, about 3–6 of them. */
export function niceTicks(lo, hi) {
	const rough = (hi - lo) / 4 || 1;
	const mag = 10 ** Math.floor(Math.log10(rough));
	const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough);
	const ticks = [];
	for (let t = Math.floor(lo / step) * step; t < hi + step; t += step) {
		ticks.push(Number(t.toFixed(6)));
		if (t >= hi) break;
	}
	return ticks;
}

/** Up to `count` whole days from first to last, evenly spread (timestamps). */
export function timeTicks(first, last, count = 4) {
	const days = Math.round((last - first) / DAY);
	const n = Math.min(count, days + 1);
	if (n <= 1) return [first];
	return Array.from(
		{ length: n },
		(_, i) => first + Math.round((days * i) / (n - 1)) * DAY,
	);
}
