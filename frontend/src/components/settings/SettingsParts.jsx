// Pieces shared by the Settings rows and forms.
import Modal from "../Modal";
import { ListRow, Switch } from "../ios/Ios";
import useMediaQuery, { MOBILE_QUERY } from "../../hooks/useMediaQuery";

// The white glyph on a row's colored tile.
export function Tile({ icon: Icon }) {
	return <Icon size={17} strokeWidth={2.2} />;
}

// A row whose form opens under it on desktop, or in a bottom sheet on phones.
// With `ownSheet` the form brings its own sheet on phones (a Done sheet).
export function EditRow({
	label,
	value,
	detail,
	saved,
	open,
	disabled,
	onToggle,
	icon,
	iconColor,
	ownSheet,
	children,
}) {
	const isMobile = useMediaQuery(MOBILE_QUERY);
	return (
		<div className={"settings-edit" + (open ? " settings-edit-open" : "")}>
			<ListRow
				icon={<Tile icon={icon} />}
				iconColor={iconColor}
				label={label}
				detail={detail}
				value={value}
				chevron
				onClick={onToggle}
				disabled={disabled}
				aria-expanded={open}
			>
				{saved && <span className="settings-saved">Saved!</span>}
			</ListRow>
			{open &&
				(isMobile && ownSheet ? (
					children
				) : isMobile ? (
					<Modal title={label} onClose={onToggle}>
						{children}
					</Modal>
				) : (
					<div className="settings-editor">{children}</div>
				))}
		</div>
	);
}

// Flips at once like iOS; while it saves, taps are ignored and "Saving…" is
// only read out, so nothing appears beside it and the row doesn't re-wrap.
export function SavingSwitch({ ariaLabel, on, saving, onToggle }) {
	return (
		<>
			{saving && <span className="settings-saved sr-only">Saving…</span>}
			<Switch
				checked={on}
				onChange={() => !saving && onToggle()}
				label={ariaLabel}
				busy={saving}
			/>
		</>
	);
}

export function Field({ id, label, children }) {
	return (
		<div className="settings-field">
			<label htmlFor={id}>{label}</label>
			{children}
		</div>
	);
}

export function FormActions({
	submitLabel,
	busy,
	disabled,
	onCancel,
	children,
}) {
	return (
		<div className="settings-actions">
			<button
				className="btn btn-primary"
				type="submit"
				disabled={busy || disabled}
			>
				{busy ? "Saving…" : submitLabel}
			</button>
			<button className="btn" type="button" onClick={onCancel}>
				Cancel
			</button>
			{children}
		</div>
	);
}

export function CurrentPassword({ value, onChange }) {
	return (
		<Field id="currentPassword" label="Current Password">
			<input
				id="currentPassword"
				type="password"
				autoComplete="current-password"
				className="settings-input"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				required
			/>
		</Field>
	);
}
