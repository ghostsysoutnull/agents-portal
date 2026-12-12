import { type Html, html } from "./html.ts";

// Writes words that open a waiting question of a known number.
export type QuestionOpener = (question: number, words: string) => Html;

// Words that open a waiting question in the Activity page's dialog, as a
// button that carries the question's number.
export function questionOpener(question: number, words: string): Html {
	return openerButton(html``, question, words);
}

// On the page of all projects, where two projects may each have a question
// of one number, the button carries the question's project too.
export function projectQuestionOpener(project: string): QuestionOpener {
	return (question, words) =>
		openerButton(html` data-project="${project}"`, question, words);
}

function openerButton(
	projectPart: Html,
	question: number,
	words: string,
): Html {
	return html`<button type="button" class="q-open"${projectPart} data-question="${question}" title="Open question ${question} and answer it">${words}</button>`;
}
