import { writeSession } from "../session-text.ts";
import type { WaitingQuestionAnswer } from "./activity-answer.ts";
import { Html } from "./html.ts";
import type { TimeText } from "./time-text.ts";

// The id of the element that holds the data, which the dialog's script reads.
export const WAITING_QUESTIONS_ID = "waiting-questions";

// What the dialog shows of a question that waits.
type DialogQuestion = {
	readonly number: number;
	readonly session: number;
	readonly sessionName?: string;
	// Such as "session 48 "questions on activity", on AP-119 (The title) ·
	// waits for 3 min".
	readonly about: string;
	readonly text: string;
	readonly hasOptions: boolean;
};

// The questions that wait, as JSON in an element of their own, for the
// dialog's script: it comes with each new <main> of the page, so the dialog
// opens a question as the newest update has it. Each "<" is written as
// <, so that a text that holds "</script>" cannot end the element.
export class WaitingQuestionsData {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(questions: readonly WaitingQuestionAnswer[]): Html {
		const json = JSON.stringify(
			questions.map((question) => this.#dialogQuestionOf(question)),
		).replaceAll("<", "\\u003c");
		return new Html(
			`<script type="application/json" id="${WAITING_QUESTIONS_ID}">${json}</script>`,
		);
	}

	#dialogQuestionOf(question: WaitingQuestionAnswer): DialogQuestion {
		const { number, session, sessionName, text, options, askedAt } = question;
		const waits = `waits for ${this.#times.elapsedSince(askedAt)}`;
		return {
			number,
			session,
			...(sessionName === undefined ? {} : { sessionName }),
			about: `${writeSession(session, sessionName)}${onText(question)} · ${waits}`,
			text,
			hasOptions: options.length > 0,
		};
	}
}

// Such as ", on AP-119 (The title)", or nothing when the session held no work
// item when it asked.
function onText({ item, itemTitle }: WaitingQuestionAnswer): string {
	if (item === undefined) {
		return "";
	}
	return itemTitle === undefined
		? `, on ${item}`
		: `, on ${item} (${itemTitle})`;
}
