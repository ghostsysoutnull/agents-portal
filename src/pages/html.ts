// Markup that may go into a page as it is.
export class Html {
	readonly #markup: string;

	constructor(markup: string) {
		this.#markup = markup;
	}

	toString(): string {
		return this.#markup;
	}
}

type Inserted = Html | string | number | readonly Inserted[];

// Builds markup from a template. Every value put into it is escaped, unless it
// is markup already; a list is put in item by item.
export function html(
	template: TemplateStringsArray,
	...values: readonly Inserted[]
): Html {
	// String.raw joins the parts it is given as they are. Given the template's
	// cooked parts, it joins the template as it reads.
	return new Html(String.raw({ raw: template }, ...values.map(markupOf)));
}

function markupOf(value: Inserted): string {
	if (value instanceof Html) {
		return value.toString();
	}
	if (Array.isArray(value)) {
		return value.map(markupOf).join("");
	}
	return escaped(String(value));
}

const ESCAPES: Readonly<Record<string, string>> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};

function escaped(text: string): string {
	return text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? "");
}
