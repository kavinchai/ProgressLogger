// Export a Backup: loads the latest of everything, then makes the file, with a
// bar that moves as each piece arrives.
import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { ListRow } from "../ios/Ios";
import useWeightLog from "../../hooks/useWeightLog";
import useNutrition from "../../hooks/useNutrition";
import useWorkouts from "../../hooks/useWorkouts";
import useSteps from "../../hooks/useSteps";
import { exportJson, exportXlsx } from "../../utils/exportData";
import { Tile } from "./SettingsParts";
import "../DataLoadingScreen.css"; // the bar

// Exports usually take less than a second: long enough to see the bar.
const MIN_BAR_MS = 500;
// On a weak signal, stop waiting and use what's saved on the device.
const MAX_WAIT_MS = 10000;

export default function ExportRow() {
	const weight = useWeightLog();
	const nutrition = useNutrition();
	const workouts = useWorkouts();
	const steps = useSteps();
	const pieces = [
		{ name: "Weight", ...weight },
		{ name: "Meals", ...nutrition },
		{ name: "Workouts", ...workouts },
		{ name: "Steps", ...steps },
	];
	const hasData = pieces.some((p) => p.data.length > 0);

	const [stage, setStage] = useState(null); // null, "loading" or "creating"
	const [loaded, setLoaded] = useState([]); // names of the pieces that arrived
	const [barShown, setBarShown] = useState(false);
	const [stale, setStale] = useState(false); // a piece isn't the latest
	// What to say afterwards: { error }, { saveAgain: true } or { stale: true }.
	const [result, setResult] = useState(null);
	const exportFile = useRef(null);
	const startedAt = useRef(0);
	const hideBar = useRef(null);

	function start(exporter) {
		clearTimeout(hideBar.current);
		exportFile.current = exporter;
		startedAt.current = Date.now();
		setResult(null);
		setLoaded([]);
		setStale(false);
		setStage("loading");
		setBarShown(true);
		const tooLong = new Promise((done) =>
			setTimeout(() => done(false), MAX_WAIT_MS),
		);
		for (const { name, refetch } of pieces) {
			Promise.race([refetch(), tooLong]).then((latest) => {
				if (latest === false) setStale(true);
				setLoaded((l) => [...l, name]);
			});
		}
	}

	function finish(outcome) {
		setStage(null);
		setResult(outcome);
		const left = startedAt.current + MIN_BAR_MS - Date.now();
		if (outcome?.error || left <= 0) setBarShown(false);
		else hideBar.current = setTimeout(() => setBarShown(false), left);
	}

	async function createFile() {
		setStage("creating");
		try {
			await exportFile.current({
				weightData: weight.data,
				nutritionData: nutrition.data,
				workoutData: workouts.data,
				stepData: steps.data,
			});
			finish(stale ? { stale: true } : null);
		} catch (ex) {
			// iOS only opens the share sheet soon after a tap, so ask for another.
			if (ex.name === "NotAllowedError") finish({ saveAgain: true });
			else finish({ error: "Couldn't export your backup. Try again." });
		}
	}

	// Runs once what just arrived is in the hooks' data.
	useEffect(() => {
		if (stage !== "loading" || loaded.length < pieces.length) return;
		const missing = pieces.find((p) => p.error || p.loading);
		if (missing)
			finish({
				error: `Couldn't get your ${missing.name.toLowerCase()}, so the backup would be incomplete. Try again later.`,
			});
		else createFile();
	});

	const current = pieces.find((p) => !loaded.includes(p.name))?.name;
	const total = pieces.length + 1; // and the file itself
	const step = Math.min(loaded.length + 1, total);
	const label = current ? `Getting ${current}…` : "Creating File…";

	return (
		<>
			<ListRow
				label="Export a Backup"
				icon={<Tile icon={Download} />}
				iconColor="#7b7f8c"
				detail={hasData ? null : "Log some data to enable export."}
			>
				<button
					className="btn btn-sm"
					type="button"
					aria-label="Export as JSON"
					onClick={() => start(exportJson)}
					disabled={!hasData || stage !== null}
				>
					JSON
				</button>
				<button
					className="btn btn-sm"
					type="button"
					aria-label="Export as XLSX"
					onClick={() => start(exportXlsx)}
					disabled={!hasData || stage !== null}
				>
					XLSX
				</button>
			</ListRow>
			<div className="settings-export">
				{barShown && (
					<div className="settings-row-note">
						<div
							className="data-loading-bar"
							role="progressbar"
							aria-label="Export progress"
							aria-valuemin={0}
							aria-valuemax={total}
							aria-valuenow={step}
							aria-valuetext={label}
						>
							<i style={{ width: `${(step / total) * 100}%` }} />
						</div>
						<p className="settings-export-step">
							<span>{label}</span>
							<span>
								{step} of {total}
							</span>
						</p>
					</div>
				)}
				{result?.error && (
					<p className="settings-error settings-row-note" role="status">
						{result.error}
					</p>
				)}
				{result?.stale && (
					<p className="settings-row-note settings-export-note" role="status">
						Couldn&apos;t get your latest data, so this backup has what&apos;s
						saved on this device.
					</p>
				)}
				{result?.saveAgain && (
					<div
						className="settings-row-note settings-export-ready"
						role="status"
					>
						Your Backup Is Ready
						<button
							className="btn btn-sm"
							type="button"
							onClick={createFile}
							disabled={stage !== null}
						>
							Save File
						</button>
					</div>
				)}
			</div>
		</>
	);
}
