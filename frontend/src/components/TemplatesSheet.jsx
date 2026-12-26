import { useState } from "react";
import { GripVertical, Plus, X } from "lucide-react";
import Modal from "./Modal";
import SheetTitleField from "./SheetTitleField";
import SwipeRow from "./SwipeRow";
import useUndoBar from "../hooks/useUndoBar";
import useWorkouts from "../hooks/useWorkouts";
import useWorkoutTemplates from "../hooks/useWorkoutTemplates";
import { errorMessage } from "../utils/errors";
import { savedName } from "../utils/pendingChanges";
import { recentExercises } from "../utils/workout";
import { sameName } from "../utils/workoutTemplates";
import "./TemplatesSheet.css";

const without = (list, i) => list.filter((_, k) => k !== i);

function moved(list, from, to) {
	const next = without(list, from);
	next.splice(to, 0, list[from]);
	return next;
}

/** "Bench Press, Lateral Raises + 3" */
function summary({ exercises }) {
	if (exercises.length === 0) return "No exercises";
	const more = exercises.length - 2;
	return exercises.slice(0, 2).join(", ") + (more > 0 ? ` + ${more}` : "");
}

/**
 * Your workout templates: a list to tap (edit), swipe (delete) or add to. With
 * `startNew` it opens on a new one and closes when that's saved.
 */
export default function TemplatesSheet({ startNew = false, onClose }) {
	const { templates, save: saveTemplates } = useWorkoutTemplates();
	const { data } = useWorkouts();
	const workouts = Array.isArray(data) ? data : [];
	// The one being edited: its place in the list, "new", or null for the list.
	const [editing, setEditing] = useState(startNew ? "new" : null);
	const [err, setErr] = useState("");
	const [undoBar, offerUndo] = useUndoBar();

	const save = async (change) => {
		setErr("");
		try {
			await saveTemplates(change);
			return true;
		} catch (ex) {
			setErr(errorMessage(ex, "Failed to save."));
			return false;
		}
	};
	const closeEditor = () => {
		setErr("");
		if (startNew) onClose();
		else setEditing(null);
	};
	async function deleteAt(i) {
		const deleted = templates[i];
		setEditing(null);
		if (!(await save((list) => list.filter((t) => t.name !== deleted.name))))
			return;
		offerUndo(`${deleted.name} template deleted`, () =>
			save((list) => [...list.slice(0, i), deleted, ...list.slice(i)]),
		);
	}

	if (editing !== null) {
		const isNew = editing === "new";
		return (
			<TemplateEditor
				key="editor"
				template={isNew ? null : templates[editing]}
				others={isNew ? templates : without(templates, editing)}
				workouts={workouts}
				suggestions={[
					...new Set([
						...recentExercises(workouts),
						...templates.flatMap((t) => t.exercises),
					]),
				]}
				err={err}
				onSave={async (template) => {
					const saved = await save((list) =>
						isNew
							? [...list, template]
							: list.map((t, i) => (i === editing ? template : t)),
					);
					if (saved) closeEditor();
				}}
				onDelete={isNew ? null : () => deleteAt(editing)}
				onClose={closeEditor}
			/>
		);
	}

	return (
		<Modal key="list" title="Templates" onClose={onClose} form={{ done: true }}>
			{err && <div className="modal-error">{err}</div>}
			<div className="sheet-group tpl-list">
				{templates.map((template, i) => (
					<SwipeRow
						key={template.name}
						label={template.name}
						openLabel={`Edit ${template.name}`}
						onOpen={() => setEditing(i)}
						onDelete={() => deleteAt(i)}
					>
						<span className="tpl-name">{template.name}</span>
						<span className="tpl-detail">{summary(template)}</span>
					</SwipeRow>
				))}
				<button
					type="button"
					className="sheet-add-row"
					onClick={() => setEditing("new")}
				>
					<Plus size={18} aria-hidden="true" />
					New Template
				</button>
			</div>
			{undoBar}
		</Modal>
	);
}

function TemplateEditor({
	template,
	others,
	workouts,
	suggestions,
	err,
	onSave,
	onDelete,
	onClose,
}) {
	const [name, setName] = useState(template?.name ?? "");
	const [exercises, setExercises] = useState(template?.exercises ?? []);
	// What's typed in the new-exercise box, or null while it's closed.
	const [adding, setAdding] = useState(null);
	const [problem, setProblem] = useState("");
	const [saving, setSaving] = useState(false);
	const [undoBar, offerUndo] = useUndoBar();

	/** The list with what was typed at the end, spelled as you've logged it. */
	function withTyped(list, typed) {
		const added = savedName((typed ?? "").trim(), workouts);
		return !added || list.some((n) => sameName(n, added))
			? list
			: [...list, added];
	}
	function add(typed) {
		setExercises((prev) => withTyped(prev, typed));
		setAdding("");
	}
	function remove(i) {
		const removed = exercises[i];
		setExercises(without(exercises, i));
		offerUndo(`${removed} deleted`, () =>
			setExercises((prev) => [...prev.slice(0, i), removed, ...prev.slice(i)]),
		);
	}

	async function submit(e) {
		e.preventDefault();
		if (saving) return;
		const list = withTyped(exercises, adding);
		const taken = others.find((t) => sameName(t.name, name));
		const found = !name.trim()
			? "Name this template."
			: taken
				? `You already have a template called ${taken.name}.`
				: list.length === 0
					? "Add at least one exercise."
					: "";
		setProblem(found);
		if (found) return;
		setSaving(true);
		await onSave({ name: name.trim(), exercises: list });
		setSaving(false);
	}

	const typed = (adding ?? "").trim().toLowerCase();
	const offered = suggestions
		.filter(
			(n) =>
				n.toLowerCase().includes(typed) &&
				!exercises.some((ex) => sameName(ex, n)),
		)
		.slice(0, 6);

	return (
		<Modal
			title={template ? "Edit Template" : "New Template"}
			onClose={onClose}
			form={{ id: "template-form", saving }}
		>
			<form id="template-form" className="wbm-form" onSubmit={submit}>
				{(problem || err) && (
					<div className="modal-error" role="alert">
						{problem || err}
					</div>
				)}
				<SheetTitleField
					label="Template Name"
					placeholder="Name this template"
					maxLength={100}
					autoFocus={!template}
					value={name}
					onChange={(e) => setName(e.target.value)}
					onKeyDown={(e) => {
						if (e.key !== "Enter") return;
						e.preventDefault();
						setAdding((prev) => prev ?? "");
					}}
				/>
				<div className="sheet-group tpl-list">
					<ExerciseRows
						exercises={exercises}
						onChange={setExercises}
						onDelete={remove}
					/>
					{adding === null ? (
						<button
							type="button"
							className="sheet-add-row"
							onClick={() => setAdding("")}
						>
							<Plus size={18} aria-hidden="true" />
							Add Exercise
						</button>
					) : (
						<>
							<input
								className="tpl-new"
								type="text"
								aria-label="New exercise"
								placeholder="Exercise name"
								autoComplete="off"
								autoCorrect="off"
								autoCapitalize="words"
								maxLength={100}
								autoFocus
								value={adding}
								onChange={(e) => setAdding(e.target.value)}
								onKeyDown={(e) => {
									if (e.key !== "Enter") return;
									e.preventDefault();
									add(adding);
								}}
							/>
							{offered.map((n) => (
								<button
									key={n}
									type="button"
									className="sheet-add-row tpl-offer"
									// The keyboard stays up, ready for the next one.
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => add(n)}
								>
									<Plus size={18} aria-hidden="true" />
									{n}
								</button>
							))}
						</>
					)}
				</div>
				{onDelete && (
					<div className="sheet-group">
						<button
							type="button"
							className="sheet-row-button sheet-row-button--danger"
							onClick={onDelete}
						>
							Delete Template
						</button>
					</div>
				)}
				{undoBar}
			</form>
		</Modal>
	);
}

/** The exercises in order: ✕ to delete, drag the grip (or arrow keys) to move. */
function ExerciseRows({ exercises, onChange, onDelete }) {
	// While a grip is held: { index, to, startY, offset, height }. The rows only
	// slide until it's let go, since moving them in the page would drop the touch.
	const [held, setHeld] = useState(null);

	function onPointerDown(e, index) {
		e.currentTarget.setPointerCapture?.(e.pointerId);
		const height = e.currentTarget.closest(".tpl-exercise").offsetHeight;
		setHeld({ index, to: index, startY: e.clientY, offset: 0, height });
	}
	function onPointerMove(e) {
		if (!held) return;
		const { index, startY, height } = held;
		const last = exercises.length - 1;
		const offset = Math.max(
			-index * height,
			Math.min((last - index) * height, e.clientY - startY),
		);
		setHeld({ ...held, offset, to: index + Math.round(offset / height) });
	}
	function drop() {
		if (held && held.to !== held.index)
			onChange(moved(exercises, held.index, held.to));
		setHeld(null);
	}
	function onKeyDown(e, index) {
		const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0);
		if (to === index || to < 0 || to >= exercises.length) return;
		e.preventDefault();
		onChange(moved(exercises, index, to));
	}

	/** How far down a row is drawn while another (or itself) is dragged. */
	function shift(i) {
		if (!held) return 0;
		const { index, to, offset, height } = held;
		if (i === index) return offset;
		if (i > index && i <= to) return -height;
		return i < index && i >= to ? height : 0;
	}

	return exercises.map((name, i) => (
		<div
			key={name}
			className={
				"tpl-exercise" +
				(held ? (held.index === i ? " is-held" : " is-shifting") : "")
			}
			style={held ? { transform: `translateY(${shift(i)}px)` } : undefined}
		>
			<span className="tpl-name">{name}</span>
			<button
				type="button"
				className="tpl-grip"
				aria-label={`Move ${name}`}
				onPointerDown={(e) => onPointerDown(e, i)}
				onPointerMove={onPointerMove}
				onPointerUp={drop}
				onPointerCancel={() => setHeld(null)}
				onKeyDown={(e) => onKeyDown(e, i)}
			>
				<GripVertical size={20} aria-hidden="true" />
			</button>
			<button
				type="button"
				className="sheet-x"
				aria-label={`Delete ${name}`}
				onClick={() => onDelete(i)}
			>
				<X size={18} aria-hidden="true" />
			</button>
		</div>
	));
}
