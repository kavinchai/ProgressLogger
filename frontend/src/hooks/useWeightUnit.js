import useUnitStore from "../store/unitStore";

const LBS_PER_KG = 2.20462;

/**
 * Convert a lbs value for display in the current unit. Kg has one decimal
 * (45 lbs is 20.4), or two for a quarter typed in kg (22.25).
 */
export function toDisplay(lbs, unit) {
	if (lbs == null) return null;
	if (unit !== "kg") return lbs;
	const kg = lbs / LBS_PER_KG;
	const exact = Math.round(kg * 100) / 100;
	// Lbs with one decimal were logged in lbs, even where they land on a quarter kg.
	const inLbs = Math.round(lbs * 10) / 10 === Number(lbs);
	const quarter = Number.isInteger(exact * 4) && !inLbs;
	return quarter ? exact : Math.round(kg * 10) / 10;
}

/**
 * Convert a user-entered value back to lbs for the API: the lbs that show as
 * what was typed. `known` are weights already logged; a value that shows one of
 * them keeps its exact lbs, so 17.5 lbs shown as 7.9 kg stays 17.5.
 */
export function fromDisplay(value, unit, known = []) {
	const num = parseFloat(value);
	if (isNaN(num)) return NaN;
	if (unit !== "kg") return num;
	const lbs = num * LBS_PER_KG;
	const hundredths = Math.round(lbs * 100) / 100;
	return (
		[
			...known.map(Number),
			Math.round(lbs * 10) / 10,
			hundredths,
			Math.floor(lbs * 100) / 100,
			Math.ceil(lbs * 100) / 100,
		].find((v) => toDisplay(v, unit) === num) ?? hundredths
	);
}

export default function useWeightUnit() {
	const unit = useUnitStore((s) => s.unit);
	const toggleUnit = useUnitStore((s) => s.toggleUnit);
	return {
		unit,
		toggleUnit,
		toDisplay: (lbs) => toDisplay(lbs, unit),
		fromDisplay: (value, known) => fromDisplay(value, unit, known),
	};
}
