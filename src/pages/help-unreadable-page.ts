import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { rowOnlyHead } from "./pages-row.ts";

// What a help page is when its doc cannot be read: the head with the row of
// links alone, "Help" marked, and the line of refusal under it. The refusal
// is all the page read, so it has no title and no list.
export function helpUnreadablePage(refusal: string): Html {
	return framedPage({
		title: "Help",
		main: html`${rowOnlyHead({ marked: "help" })}
<p class="refusal">${refusal}</p>`,
	});
}
