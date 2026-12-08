import { lengthBetween } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import type { TimelineQuestionAnswer } from "./timeline-answer.ts";
import { NEW_MS, type TimelineGround } from "./timeline-ground.ts";
import { firstCharacters, firstLineOf } from "./timeline-pointer-text.ts";
import { percentText } from "./timeline-scale.ts";

const LEFT_EDGE = 0;

// What the pointer says of how a question that ended was answered.
const PLACES = { terminal: "at the terminal", telegram: "on Telegram" };

// The bands and the marks of a session's questions, in its row "what
// happened": a band for as long as a question waited, a "?" where it was
// asked and a "↵" or a "×" where it ended. A question closed by asking again
// has no end mark: the next question's "?" stands there. They stand outside the stepping of
// the other marks.
export class QuestionMarks {
	readonly #ground: TimelineGround;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
	}

	render(questions: readonly TimelineQuestionAnswer[]): Html[] {
		return questions.map(
			(question) =>
				html`${this.#band(question)}${this.#asked(question)}${this.#ended(question)}`,
		);
	}

	#band(question: TimelineQuestionAnswer): Html {
		const { scale, times } = this.#ground;
		const end = endOf(question);
		const { left, right } = scale.barBetween(question.askedAt, end);
		const classes = end === undefined ? "tl-wait tl-open" : "tl-wait";
		const waited =
			end === undefined
				? times.elapsedSince(question.askedAt)
				: lengthBetween(question.askedAt, end);
		const pointer = [
			nameOf(question),
			`waited ${waited}`,
			firstLineOf(question.text),
		]
			.filter((part) => part !== "")
			.join(" · ");
		return html`<i class="${classes}" style="left:${percentText(left)};width:${percentText(right - left)}" title="${pointer}"></i>`;
	}

	// Only when it was asked in the window.
	#asked(question: TimelineQuestionAnswer): Html {
		const { askedAt } = question;
		if (this.#ground.scale.placeOf(askedAt) < LEFT_EDGE) {
			return html``;
		}
		const said = [
			this.#ground.times.timeOfDay(askedAt),
			`${nameOf(question)} asked`,
			firstLineOf(question.text),
		]
			.filter((part) => part !== "")
			.join(" · ");
		return this.#mark(askedAt, "?", said);
	}

	#ended(question: TimelineQuestionAnswer): Html {
		const end = endOf(question);
		if (end === undefined || question.closedBecause === "asked-again") {
			return html``;
		}
		const said = `${this.#ground.times.timeOfDay(end)} · ${nameOf(question)} ${endText(question)}`;
		return this.#mark(end, question.state === "answered" ? "↵" : "×", said);
	}

	#mark(at: string, sign: string, pointer: string): Html {
		const { scale } = this.#ground;
		const isNew = scale.ageMs(at) <= NEW_MS;
		const classes = isNew ? "tl-ev tl-q tl-new" : "tl-ev tl-q";
		return html`<span class="${classes}" style="left:${percentText(scale.placeOf(at))}" title="${pointer}">${sign}</span>`;
	}
}

function nameOf({ number }: TimelineQuestionAnswer): string {
	return `Question ${number}`;
}

function endOf({
	answeredAt,
	closedAt,
}: TimelineQuestionAnswer): string | undefined {
	return answeredAt ?? closedAt;
}

function endText({ state, where, answer }: TimelineQuestionAnswer): string {
	if (state !== "answered" || where === undefined) {
		return "closed with no answer";
	}
	return `answered ${PLACES[where]}: ${firstCharacters(answer ?? "")}`;
}
