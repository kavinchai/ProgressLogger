// Builds the Settings "Export a Backup" files and hands them to the user.
import { buildDayRows } from "./stats";
import { groupByExercise } from "./workout";
import { formatDateShort as formatDate } from "./date";
import { isIOSApp } from "../native/platform";

function buildExportData({ weightData, nutritionData, workoutData, stepData }) {
	const allDates = [
		...new Set([
			...weightData.map((x) => x.logDate),
			...nutritionData.map((x) => x.logDate),
			...workoutData.map((x) => x.sessionDate),
			...stepData.map((x) => x.logDate),
		]),
	].sort((a, b) => b.localeCompare(a));

	const rows = buildDayRows(
		allDates,
		weightData,
		nutritionData,
		workoutData,
		stepData,
	);

	const statsData = rows.map((row) => ({
		Date: formatDate(row.date),
		Weight: row.weight != null ? row.weight : "",
		Calories: row.calories != null ? row.calories : "",
		Protein: row.protein != null ? row.protein : "",
		Steps: row.steps != null ? row.steps : "",
		Workout: row.workout ?? "",
	}));

	const workoutRows = [];

	for (const row of rows) {
		if (!row.workoutEntry?.exerciseSets?.length) continue;

		const groups = groupByExercise(row.workoutEntry.exerciseSets);
		for (const g of groups) {
			const exportRow = {
				Date: formatDate(row.date),
				Exercise: g.name,
				Weight: g.weight,
			};
			for (const s of g.sets) {
				exportRow[`Set ${s.setNumber}`] = s.reps != null ? s.reps : "";
			}
			workoutRows.push(exportRow);
		}
	}

	const maxSets = workoutRows.reduce((max, row) => {
		const nums = Object.keys(row)
			.filter((k) => k.startsWith("Set "))
			.map((k) => parseInt(k.replace("Set ", "")));
		return Math.max(max, ...nums, 0);
	}, 0);
	const setHeaders = Array.from({ length: maxSets }, (_, i) => `Set ${i + 1}`);
	const normalizedWorkoutRows = workoutRows.map((row) => {
		const normalized = {
			Date: row.Date,
			Exercise: row.Exercise,
			Weight: row.Weight,
		};
		for (const h of setHeaders) normalized[h] = row[h] ?? "";
		return normalized;
	});

	// Build nutrition rows (one per meal) from the raw nutritionData hook
	const nutritionRows = [];
	for (const entry of nutritionData) {
		if (!entry.meals?.length) continue;
		for (const meal of entry.meals) {
			const dayType =
				(entry.dayType ?? "training").charAt(0).toUpperCase() +
				(entry.dayType ?? "training").slice(1);
			nutritionRows.push({
				Date: formatDate(entry.logDate),
				"Day Type": dayType,
				Label: meal.mealLabel ?? "",
				Meal: meal.mealName ?? "",
				Restaurant: meal.restaurant ?? "",
				Calories: meal.calories ?? "",
				Protein: meal.proteinGrams ?? "",
			});
		}
	}

	return { statsData, normalizedWorkoutRows, nutritionRows };
}

// The iPhone app can't download files, so it opens the share sheet instead
// (Save to Files, AirDrop, Mail…).
async function shareFile(content, name, type) {
	try {
		await navigator.share({ files: [new File([content], name, { type })] });
	} catch (ex) {
		// Closed without sharing, or tapped again while it's open.
		if (!["AbortError", "InvalidStateError"].includes(ex.name)) throw ex;
	}
}

// xlsx is large, so it's only downloaded when someone actually exports.
export async function exportXlsx(data) {
	const XLSX = await import("xlsx");
	const { statsData, normalizedWorkoutRows, nutritionRows } =
		buildExportData(data);
	const ws1 = XLSX.utils.json_to_sheet(statsData);
	const ws2 = XLSX.utils.json_to_sheet(
		normalizedWorkoutRows.length
			? normalizedWorkoutRows
			: [{ Date: "", Exercise: "", Weight: "" }],
	);
	const ws3 = XLSX.utils.json_to_sheet(
		nutritionRows.length
			? nutritionRows
			: [
					{
						Date: "",
						"Day Type": "",
						Label: "",
						Meal: "",
						Restaurant: "",
						Calories: "",
						Protein: "",
					},
				],
	);
	const wb = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(wb, ws1, "Total Stats");
	XLSX.utils.book_append_sheet(wb, ws2, "Workouts");
	XLSX.utils.book_append_sheet(wb, ws3, "Nutrition");
	if (isIOSApp()) {
		return shareFile(
			XLSX.write(wb, { type: "array", bookType: "xlsx" }),
			"total-stats.xlsx",
			"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		);
	}
	XLSX.writeFile(wb, "total-stats.xlsx");
}

export async function exportJson(data) {
	const { statsData, normalizedWorkoutRows, nutritionRows } =
		buildExportData(data);
	const json = JSON.stringify(
		{
			totalStats: statsData,
			workouts: normalizedWorkoutRows,
			nutrition: nutritionRows,
		},
		null,
		2,
	);
	if (isIOSApp())
		return shareFile(json, "total-stats.json", "application/json");
	const blob = new Blob([json], { type: "application/json" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = "total-stats.json";
	a.click();
	URL.revokeObjectURL(url);
}
