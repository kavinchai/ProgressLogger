// Data: export a backup, or import one.
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { ListGroup, ListRow } from "../ios/Ios";
import useWeightLog from "../../hooks/useWeightLog";
import useNutrition from "../../hooks/useNutrition";
import useWorkouts from "../../hooks/useWorkouts";
import useSteps from "../../hooks/useSteps";
import api from "../../api";
import ExportRow from "./ExportRow";
import { Tile } from "./SettingsParts";

const IMPORT_TYPES = [
	{ key: "weight", label: "Weight" },
	{ key: "nutrition", label: "Meals" },
	{ key: "workouts", label: "Workouts" },
	{ key: "steps", label: "Steps" },
];

function ImportResult({ result }) {
	if (!result.ok) {
		return (
			<p className="settings-error settings-row-note">
				Import failed — check file format
			</p>
		);
	}
	return (
		<div className="settings-row-note">
			<p className="settings-import-ok">
				✓ Import complete · {result.fileName}
			</p>
			<table className="settings-import-table">
				<thead>
					<tr>
						<th />
						{IMPORT_TYPES.map((t) => (
							<th key={t.key}>{t.label}</th>
						))}
					</tr>
				</thead>
				<tbody>
					{["Imported", "Skipped"].map((kind) => (
						<tr key={kind}>
							<th scope="row">{kind}</th>
							{IMPORT_TYPES.map((t) => (
								<td key={t.key}>{result.counts[`${t.key}${kind}`] ?? 0}</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export default function DataGroup() {
	const { refetch: refetchWeight } = useWeightLog();
	const { refetch: refetchNutrition } = useNutrition();
	const { refetch: refetchWorkouts } = useWorkouts();
	const { refetch: refetchSteps } = useSteps();

	const [importResult, setImportResult] = useState(null);
	const [importing, setImporting] = useState(false);
	const fileInputRef = useRef(null);

	async function handleImportJson(e) {
		const file = e.target.files?.[0];
		if (!fileInputRef.current) return;
		fileInputRef.current.value = "";
		if (!file || importing) return;

		setImporting(true);
		setImportResult(null);
		try {
			const payload = JSON.parse(await file.text());
			const res = await api.post("/import", payload);
			setImportResult({ ok: true, fileName: file.name, counts: res.data });
			refetchWeight();
			refetchNutrition();
			refetchWorkouts();
			refetchSteps();
		} catch {
			setImportResult({ ok: false });
		} finally {
			setImporting(false);
		}
	}

	return (
		<ListGroup header="Data" label="Data">
			<ExportRow />
			<ListRow
				label="Import a Backup"
				icon={<Tile icon={Upload} />}
				iconColor="#7b7f8c"
				detail="Restore a JSON export. Duplicates are skipped."
			>
				<button
					className="btn btn-sm"
					type="button"
					disabled={importing}
					onClick={() => fileInputRef.current?.click()}
				>
					{importing ? "Importing…" : "Choose JSON File"}
				</button>
				<input
					ref={fileInputRef}
					type="file"
					accept=".json"
					style={{ display: "none" }}
					onChange={handleImportJson}
				/>
			</ListRow>
			{importResult && <ImportResult result={importResult} />}
		</ListGroup>
	);
}
