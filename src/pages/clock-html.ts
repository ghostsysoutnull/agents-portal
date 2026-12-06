import { type Html, html } from "./html.ts";

// A clock time as a digital clock shows it: its colons set apart so that the
// page's styles can dim them. The text stays the time as written.
export function clockHtml(clockTime: string, className: string): Html {
	const parts = clockTime
		.split(":")
		.map((part, index) =>
			index === 0 ? part : html`<span class="colon">:</span>${part}`,
		);
	return html`<span class="clock ${className}">${parts}</span>`;
}
