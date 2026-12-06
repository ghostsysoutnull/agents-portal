import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { periodLinks } from "./quality-period.ts";

// What the Quality page answers to a `days` that is no period, with the three
// periods to choose from. It is the same for a project that does not exist.
export function noSuchPeriodPage(project: string): Html {
	return framedPage({
		title: "No such period",
		main: html`<h1>No such period</h1>
<p>The Quality page shows the last 7 days, the last 30 days or everything.</p>
<p class="periods">${periodLinks(project)}</p>`,
	});
}
