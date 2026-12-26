import { useEffect, useState } from "react";
import { tapDelete } from "../native/haptics";
import "../components/Toast.css";

const UNDO_MS = 5000;

/**
 * An Undo bar inside a sheet, for a delete that hasn't been saved anywhere
 * yet (useDeleteWithUndo is for ones the server knows about). Returns the bar,
 * to go last in the sheet, and offerUndo(message, onUndo) to show it.
 */
export default function useUndoBar() {
	const [undo, setUndo] = useState(null);

	useEffect(() => {
		if (!undo) return undefined;
		const timer = setTimeout(() => setUndo(null), UNDO_MS);
		return () => clearTimeout(timer);
	}, [undo]);

	const bar = undo && (
		<div className="toast toast--undo sheet-undo" role="status">
			<span className="toast-message">{undo.message}</span>
			<button
				type="button"
				className="toast-action"
				onClick={() => {
					setUndo(null);
					undo.onUndo();
				}}
			>
				Undo
			</button>
		</div>
	);
	const offerUndo = (message, onUndo) => {
		tapDelete();
		setUndo({ message, onUndo });
	};
	return [bar, offerUndo];
}
