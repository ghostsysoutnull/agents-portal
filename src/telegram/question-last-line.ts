import type { ClosedBecause } from "../record/questions.ts";
import type { SettledQuestion } from "./question-answer.ts";
import { cutAfter } from "./utf16-cut.ts";

// The longest answer quoted in the last line, in UTF-16 units.
const LONGEST_ANSWER = 300;

const LINE_BREAK = /\r\n|\r|\n/;

type Closing = { readonly project: string; readonly session: number };

const CLOSED_LINES: Readonly<
	Record<ClosedBecause, (closing: Closing) => string>
> = {
	"asked-again": ({ session }) => `Closed: session ${session} asked again.`,
	"handed-off": ({ session }) => `Closed: session ${session} handed off.`,
	"went-on": ({ session }) =>
		`Closed: session ${session} went on with other work.`,
	"found-dead": ({ session }) =>
		`Closed: session ${session} was found dead. Answer at the terminal.`,
	"switched-off": ({ project }) =>
		`Closed: Telegram was turned off for ${project}. Answer at the terminal.`,
};

// The last line of a question's message once it is no longer open: where it
// was answered, or why it was closed.
export function lastLineOf(project: string, question: SettledQuestion): string {
	if (question.state === "closed") {
		return CLOSED_LINES[question.closedBecause]({
			project,
			session: question.session,
		});
	}
	return question.where === "terminal"
		? "Answered at the terminal."
		: `Answered on Telegram: ${quotedAnswer(question.answer)}`;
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
