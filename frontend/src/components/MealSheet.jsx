import { useId, useRef, useState } from "react";
import { tapSuccess } from "../native/haptics";
import useAutoSave from "../hooks/useAutoSave";
import Modal from "./Modal";
import { Switch } from "./ios/Ios";
import SheetField from "./SheetField";

const skippedName = (slot) => `Skipped ${slot}`;

const toInt = (v) => {
	const n = parseInt(v, 10);
	return Number.isNaN(n) ? 0 : n;
};

// A skipped meal opens ticked with blank fields; untick to log what you ate.
function fieldsFrom(meal, slot) {
	const skipped = Boolean(slot) && meal?.mealName === skippedName(slot);
	return {
		skipped,
		label: meal?.mealLabel ?? "",
		name: skipped ? "" : (meal?.mealName ?? ""),
		restaurant: skipped ? "" : (meal?.restaurant ?? ""),
		calories: skipped ? "" : String(meal?.calories ?? ""),
		protein: skipped ? "" : String(meal?.proteinGrams ?? ""),
	};
}

// A blank restaurant is left out, which the backend stores as none.
function bodyFrom(fields, slot) {
	if (fields.skipped) {
		return {
			mealLabel: slot,
			mealName: skippedName(slot),
			calories: 0,
			proteinGrams: 0,
		};
	}
	const restaurant = fields.restaurant.trim();
	return {
		mealLabel: slot ?? (fields.label.trim() || null),
		mealName: fields.name.trim() || null,
		...(restaurant && { restaurant }),
		calories: toInt(fields.calories),
		proteinGrams: toInt(fields.protein),
	};
}

// Return moves to the next box.
function goToNextBox(e) {
	if (e.key !== "Enter") return;
	e.preventDefault();
	const boxes = [...e.currentTarget.querySelectorAll("input")];
	boxes[boxes.indexOf(e.target) + 1]?.focus();
}

/**
 * Add or edit one meal; it saves as you go (useAutoSave). A new meal is
 * created once something's filled in, and later changes update it. Breakfast / Lunch / Dinner (`slot`) get a "Skipped"
 * tick box; any other meal gets a name field instead.
 */
export default function MealSheet({
	slot,
	meal,
	restaurants,
	onSave,
	onClose,
}) {
	const restaurantListId = useId();
	const [fields, setFields] = useState(() => fieldsFrom(meal, slot));
	const update = (patch) => setFields((f) => ({ ...f, ...patch }));
	// The meal's id, once it exists: later saves update it.
	const mealId = useRef(meal?.id ?? null);

	const body = bodyFrom(fields, slot);
	const empty =
		!body.mealName &&
		fields.calories === "" &&
		fields.protein === "" &&
		(slot || !body.mealLabel);
	const { flush, close, saving, error } = useAutoSave({
		values: fields,
		// Nothing to create until something's filled in.
		ready: Boolean(mealId.current) || !empty,
		save: async () => {
			const id = await onSave(mealId.current, body);
			mealId.current ??= id ?? null;
			tapSuccess();
		},
		onClose,
	});

	const title = slot ?? (meal ? meal.mealLabel || "Meal" : "Add Meal");

	return (
		<Modal title={title} onClose={close} form={{ done: true }}>
			<form
				className="modal-form"
				onBlur={flush}
				onSubmit={(e) => {
					e.preventDefault();
					close();
				}}
			>
				{error && <div className="modal-error">{error}</div>}
				<fieldset
					className="sheet-group"
					disabled={fields.skipped}
					onKeyDown={goToNextBox}
				>
					{!slot && (
						<SheetField
							label="Name"
							inputLabel="Meal name"
							placeholder="Snack"
							enterKeyHint="next"
							maxLength={50}
							value={fields.label}
							onChange={(e) => update({ label: e.target.value })}
						/>
					)}
					<SheetField
						label="What"
						inputLabel="What you ate"
						placeholder="Chicken and rice"
						enterKeyHint="next"
						maxLength={100}
						value={fields.name}
						onChange={(e) => update({ name: e.target.value })}
					/>
					<SheetField
						label="Where"
						inputLabel="Restaurant"
						placeholder="Optional"
						enterKeyHint="next"
						maxLength={100}
						list={restaurantListId}
						value={fields.restaurant}
						onChange={(e) => update({ restaurant: e.target.value })}
					/>
					<SheetField
						label="Calories"
						type="number"
						inputMode="numeric"
						min="0"
						placeholder="0"
						unit="kcal"
						value={fields.calories}
						onChange={(e) => update({ calories: e.target.value })}
					/>
					<SheetField
						label="Protein"
						inputLabel="Protein (g)"
						type="number"
						inputMode="numeric"
						min="0"
						placeholder="0"
						unit="g"
						value={fields.protein}
						onChange={(e) => update({ protein: e.target.value })}
					/>
				</fieldset>
				{slot && (
					<>
						<div className="sheet-group sheet-group--spaced">
							<div className="sheet-switch-row">
								<span>Skipped {slot}</span>
								<Switch
									label={`Skipped ${slot}`}
									checked={fields.skipped}
									disabled={saving}
									onChange={(skipped) => update({ skipped })}
								/>
							</div>
						</div>
						<p className="sheet-footnote">
							Logs {slot.toLowerCase()} as skipped, with 0 kcal and 0 g protein.
						</p>
					</>
				)}
				<datalist id={restaurantListId}>
					{restaurants.map((name) => (
						<option key={name} value={name} />
					))}
				</datalist>
			</form>
		</Modal>
	);
}
