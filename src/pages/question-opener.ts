import { type Html, html } from "./html.ts";

// Words that open a waiting question in the Activity page's dialog, as a
// button that carries the question's number.
export function questionOpener(question: number, words: string): Html {
	return html`<button type="button" class="q-open" data-question="${question}" title="Open question ${question} and answer it">${words}</button>`;
}
