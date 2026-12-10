import { dueSignsText } from "../retrospective-words.ts";
import { excerptOf } from "./excerpt.ts";
import { faultKindsPart } from "./fault-kinds-part.ts";
import { type Html, html } from "./html.ts";
import { statusMark } from "./marks.ts";
import { panel } from "./panel.ts";
import {
	cell,
	mutedLine,
	numberCell,
	timeCell,
	wideCell,
} from "./quality-cells.ts";
import { type Column, row, tableOf } from "./quality-table.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import type { RetrospectivePeriodAnswer } from "./retrospective-periods-answer.ts";
import type {
	RetrospectiveAnswer,
	RetrospectiveDueAnswer,
	RetrospectivesAnswer,
} from "./retrospectives-answer.ts";
import { sessionLink, type WrittenSession } from "./session-link.ts";
import { idValue, wordValue } from "./sort-value.ts";
import { suggestionsPart } from "./suggestions-part.ts";
import type { TimeText } from "./time-text.ts";
import { workAfterRetrospectivesPart } from "./work-after-retrospectives-part.ts";
import { workItemLink } from "./work-item-link.ts";

const HEADING = "Retrospectives";
const PERIOD_LINE = "Over everything, whatever the period shown above.";
const EMPTY_LINE = "No retrospective yet.";

const COLUMNS: readonly Column[] = [
	{ name: "Number", isNumber: true },
	{ name: "Work item" },
	{ name: "Started by" },
	{ name: "Started" },
	{ name: "Status" },
	{ name: "Summary" },
];

// The retrospectives of a project, its suggestions and its kinds of fault,
// over everything whatever the period shown: whether one is due or under way,
// each retrospective, the work after each, each suggestion, and the kinds. A
// number of a retrospective or a count of the due is written as the agents'
// text writes it, with no thousands separated.
export class RetrospectivesSection {
	readonly #project: string;
	readonly #times: TimeText;

	constructor(project: string, times: TimeText) {
		this.#project = project;
		this.#times = times;
	}

	render(
		{ retrospectives, suggestions, kinds, unsorted, due }: RetrospectivesAnswer,
		periods: readonly RetrospectivePeriodAnswer[],
	): Html {
		return panel(
			html`${HEADING}`,
			html`<p class="muted">${PERIOD_LINE}</p>
<p>${dueLine(this.#project, retrospectives, due)}</p>
${this.#table(retrospectives)}${workAfterRetrospectivesPart(periods, this.#project)}
${suggestionsPart(suggestions, this.#project)}
${faultKindsPart(kinds, unsorted)}`,
		);
	}

	#table(retrospectives: readonly RetrospectiveAnswer[]): Html {
		if (retrospectives.length === 0) {
			return html`<p class="muted">${EMPTY_LINE}</p>`;
		}
		return tableOf(
			COLUMNS,
			retrospectives.map((retrospective) => this.#row(retrospective)),
		);
	}

	#row(retrospective: RetrospectiveAnswer): Html {
		const { number, item, session, startedAt, status, summary } = retrospective;
		return row([
			numberCell(retrospectiveLink(this.#project, number), number),
			cell(workItemLink(this.#project, item), idValue(item)),
			cell(sessionLink(this.#project, starterOf(retrospective)), session),
			timeCell(this.#times.clockTime(startedAt), startedAt),
			cell(
				html`${statusMark(status)}${heldLine(this.#project, retrospective)}`,
				wordValue(status),
			),
			summaryCell(summary),
		]);
	}
}

function summaryCell(summary?: string): Html {
	const excerpt = summary === undefined ? undefined : excerptOf(summary);
	return excerpt === undefined
		? wideCell("")
		: wideCell(excerpt, wordValue(excerpt));
}

// The session that started it, with its name.
export function starterOf({
	session,
	sessionName,
}: RetrospectiveAnswer): WrittenSession {
	return { number: session, name: sessionName };
}

// Under "started": who holds it, or that none does.
export function heldLine(
	project: string,
	retrospective: RetrospectiveAnswer,
): Html {
	if (retrospective.status !== "started") {
		return html``;
	}
	return mutedLine(heldByText(project, retrospective));
}

// Such as "held by session 2", with its name, or "not held".
function heldByText(
	project: string,
	{ heldBy, heldByName }: RetrospectiveAnswer,
): Html | string {
	return heldBy === undefined
		? "not held"
		: html`held by ${sessionLink(project, { number: heldBy, name: heldByName })}`;
}

// Due, the newest under way, or neither. Only the newest can be under way: an
// older one brought back is started too, and shows in the table alone.
function dueLine(
	project: string,
	retrospectives: readonly RetrospectiveAnswer[],
	due?: RetrospectiveDueAnswer,
): Html | string {
	if (due !== undefined) {
		return `A retrospective is due: ${dueSignsText(due)}.`;
	}
	const newest = retrospectives.at(-1);
	if (newest?.status !== "started") {
		return "No retrospective is due.";
	}
	return newest.heldBy === undefined
		? `Retrospective ${newest.number} is under way and not held.`
		: html`Retrospective ${newest.number} is under way, ${heldByText(project, newest)}.`;
}
