const key = (name) => (name ?? "").trim().toLowerCase();

/** The same name, whatever the capitals and spaces around it. */
export const sameName = (a, b) => key(a) === key(b);

/** The template called `name`, if there is one. */
export const templateNamed = (templates, name) =>
	templates.find((t) => sameName(t.name, name));
