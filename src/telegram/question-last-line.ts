import type {
	AnswerPlace,
	ClosedBecause,
	Question,
} from "../record/questions.ts";
import type { SettledQuestion } from "./question-answer.ts";
import { cutAfter } from "./utf16-cut.ts";

// The longest answer quoted in the last line, in UTF-16 units.
const LONGEST_ANSWER = 300;

const LINE_BREAK = /\r\n|\r|\n/;

const CLOSED_LINES: Readonly<
	Record<ClosedBecause, (session: number) => string>
> = {
	"asked-again": (session) => `Closed: session ${session} asked again.`,
	"handed-off": (session) => `Closed: session ${session} handed off.`,
	"found-dead": (session) =>
		`Closed: session ${session} was found dead. Answer at the terminal.`,
};

// The answer given at the terminal is there already, so it is not quoted.
const ANSWERED_LINES: Readonly<
	Record<AnswerPlace, (answer: string) => string>
> = {
	terminal: () => "Answered at the terminal.",
	telegram: (answer) => `Answered on Telegram: ${quotedAnswer(answer)}`,
	page: (answer) => `Answered on the page: ${quotedAnswer(answer)}`,
};

// The last line of an open question's message once its project's switch is
// turned off, and what the bot says to a tap or a reply for it then.
export function turnedOffLine(project: string): string {
	return `Telegram was turned off for ${project}. Answer at the terminal.`;
}

// The last line of a question's message once it is no longer open: where it
// was answered, or why it was closed.
export function lastLineOf(question: SettledQuestion): string {
	if (question.state === "closed") {
		return CLOSED_LINES[question.closedBecause](question.session);
	}
	return ANSWERED_LINES[question.where](question.answer);
}

// The last line of a question as the record reads it, for the reader, which
// reaches the record directly. Throws for an open question, which has none.
export function lastLineOfRecorded(question: Question): string {
	return lastLineOf(settledOf(question));
}

function settledOf({
	state,
	answer,
	where,
	closedBecause,
	...asked
}: Question): SettledQuestion {
	if (state === "answered" && answer !== undefined && where !== undefined) {
		return { ...asked, state, answer, where };
	}
	if (state === "closed" && closedBecause !== undefined) {
		return { ...asked, state, closedBecause };
	}
	throw new Error(`Question ${asked.number} is open: it has no last line.`);
}

// The answer's first line with a character that is not white space, with the
// white space around it taken off. An answer always has one.
function quotedAnswer(answer: string): string {
	const firstLine =
		answer
			.split(LINE_BREAK)
			.map((line) => line.trim())
			.find((line) => line !== "") ?? "";
	return cutAfter(firstLine, LONGEST_ANSWER);
}
