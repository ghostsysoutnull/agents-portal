import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { rowOnlyHead } from "./pages-row.ts";

// What a browser is shown for an address that is not there: the line the
// door refuses it with, and the row of links as the way back.
export function noSuchAddressPage(refusal: string): Html {
	return framedPage({
		title: "No such address",
		main: html`${rowOnlyHead({ marked: "none" })}
<h1>No such address</h1>
<p class="refusal">${refusal}</p>`,
	});
}
