import type { AllProjectsQuestionAnswer } from "./all-projects-activity-answer.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { projectColourStyle, projectNameLink } from "./project-name-link.ts";
import type { QuestionInProject } from "./question-in-project.ts";
import { projectQuestionOpener } from "./question-opener.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { firstLineOf } from "./timeline-pointer-text.ts";
import { countText } from "./tokens-figure.ts";
import { workItemLink } from "./work-item-link.ts";

const HEADING = "Waiting for you";

// The panel "Waiting for you" of the Activity page of all projects: a row for
// each question that waits, the one asked first first, with the words that
// open it in the page's dialog. With none it reads one muted line, without
// its amber.
export class WaitingForYouSection {
	readonly #times: TimeText;
	readonly #chosen: TimelineChoice;

	constructor(times: TimeText, chosen: TimelineChoice) {
		this.#times = times;
		this.#chosen = chosen;
	}

	render(questions: readonly QuestionInProject[]): Html {
		if (questions.length === 0) {
			return panel(
				html`${HEADING}`,
				html`<p class="muted">No session waits for you.</p>`,
			);
		}
		return panel(
			html`${HEADING} <span class="count">${questionsText(questions.length)}</span>`,
			html`<table class="waits">
<thead><tr><th>Project</th><th>Session</th><th>Question</th><th>Waits</th></tr></thead>
<tbody>${questions.map((asked) => this.#row(asked))}</tbody>
</table>`,
			"waiting",
		);
	}

	#row({ question, project }: QuestionInProject): Html {
		const session = { number: question.session, name: question.sessionName };
		return html`<tr style="${projectColourStyle(project)}"><td class="proj">${projectNameLink(project, this.#chosen)}</td><td class="who">${sessionLink(project.key, session)}</td>${questionCell(question)}${this.#waitsCell(question)}</tr>
`;
	}

	// For how long, counted to the answer's time, and since when.
	#waitsCell({ askedAt }: AllProjectsQuestionAnswer): Html {
		const times = this.#times;
		return html`<td><span class="tl-waits">for ${times.elapsedSince(askedAt)}</span><div class="said muted">since ${times.clockTime(askedAt)}</div></td>`;
	}
}

function questionCell(question: AllProjectsQuestionAnswer): Html {
	const { project, number, text } = question;
	const opener = projectQuestionOpener(project)(number, `Question ${number}`);
	return html`<td>${opener} <span class="muted">·</span> ${firstLineOf(text)}${askedOn(question)}</td>`;
}

// The work item the session held when it asked, such as "on AP-297, Its
// title", or nothing when it held none.
function askedOn({
	project,
	item,
	itemTitle,
}: AllProjectsQuestionAnswer): Html {
	if (item === undefined) {
		return html``;
	}
	const title = itemTitle === undefined ? html`` : html`, ${itemTitle}`;
	return html`<div class="said muted">on ${workItemLink(project, item)}${title}</div>`;
}

// Such as "1 question" or "1,200 questions".
function questionsText(count: number): string {
	return `${countText(count)} ${count === 1 ? "question" : "questions"}`;
}
