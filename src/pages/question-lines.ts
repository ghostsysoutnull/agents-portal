import type { QuestionEntry } from "./activity-answer.ts";
import { ANSWER_PLACES } from "./answer-places.ts";
import { cutTo, firstFilledLineOf } from "./excerpt.ts";
import { html } from "./html.ts";
import type { FeedLine } from "./repository-lines.ts";
import { sessionLink } from "./session-link.ts";

// The longest first words of a question in its line, in characters.
const FIRST_WORDS_LENGTH = 60;

const LINE_BREAK = /\r\n|\r|\n/g;

// The record knows no human, so an answer given on Telegram or on the page
// has no who, as a push has none.
const NO_WHO = html``;

// The line of a question asked or answered: such as "session 41 asked
// question 4: Which first?", "session 41 was given the answer to question 4
// at the terminal: z", or "question 4 of session 41 was answered on Telegram:
// Z" with no who.
export function questionLineOf(
	entry: QuestionEntry,
	project: string,
): FeedLine {
	const session = sessionLink(project, {
		number: entry.session,
		name: entry.sessionName,
	});
	const question = `question ${entry.question}`;
	if (entry.what === "question-asked") {
		return {
			who: session,
			sentence: html`asked ${question}: ${firstWordsOf(entry.text)}`,
		};
	}
	const answer = oneLineOf(entry.answer);
	if (entry.where === "terminal") {
		return {
			who: session,
			sentence: html`was given the answer to ${question} ${ANSWER_PLACES.terminal}: ${answer}`,
		};
	}
	return {
		who: NO_WHO,
		sentence: html`${question} of ${session} was answered ${ANSWER_PLACES[entry.where]}: ${answer}`,
	};
}

// The first line with a character that is not white space, cut to 60
// characters.
function firstWordsOf(text: string): string {
	return cutTo(firstFilledLineOf(text) ?? "", FIRST_WORDS_LENGTH);
}

// The answer whole, its line breaks as spaces.
function oneLineOf(answer: string): string {
	return answer.replace(LINE_BREAK, " ");
}
