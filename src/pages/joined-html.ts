import { type Html, html } from "./html.ts";

// The pieces one after another, with the separator between each two.
export function joinedHtml(
	pieces: readonly (Html | string)[],
	separator: Html | string,
): Html {
	return html`${pieces.map((piece, index) => (index === 0 ? html`${piece}` : html`${separator}${piece}`))}`;
}
