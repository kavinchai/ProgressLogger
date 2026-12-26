import { Pencil } from "lucide-react";

/**
 * A sheet's name as a big title with a pencil. Tapping it, pencil included,
 * edits it. The hidden copy of the text sizes the box, so the pencil sits
 * right after the name.
 */
export default function SheetTitleField({ label, ...input }) {
	return (
		<div
			className="wbm-title-row"
			onClick={(e) => e.currentTarget.querySelector("input").focus()}
		>
			<span
				className="wbm-title-field"
				data-value={input.value || input.placeholder}
			>
				<input
					className="wbm-title-input"
					type="text"
					aria-label={label}
					autoComplete="off"
					{...input}
				/>
			</span>
			<Pencil className="wbm-title-pencil" size={19} aria-hidden="true" />
		</div>
	);
}
