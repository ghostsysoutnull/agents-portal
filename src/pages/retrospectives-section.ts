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
import type {
	RetrospectiveAnswer,
	RetrospectiveDueAnswer,
	RetrospectivesAnswer,
} from "./retrospectives-answer.ts";
import { idValue, wordValue } from "./sort-value.ts";
import { suggestionsPart } from "./suggestions-part.ts";
import type { TimeText } from "./time-text.ts";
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
// each retrospective, each suggestion, and the kinds. A number of a
// retrospective or a count of the due is written as the agents' text writes
// it, with no thousands separated.
export class RetrospectivesSection {
	readonly #project: string;
	readonly #times: TimeText;

	constructor(project: string, times: TimeText) {
		this.#project = project;
		this.#times = times;
	}

	render({
		retrospectives,
		suggestions,
		kinds,
		unsorted,
		due,
	}: RetrospectivesAnswer): Html {
		return panel(
			html`${HEADING}`,
			html`<p class="muted">${PERIOD_LINE}</p>
<p>${dueLine(retrospectives, due)}</p>
${this.#table(retrospectives)}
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

	#row({
		number,
		item,
		session,
		startedAt,
		status,
		heldBy,
		summary,
	}: RetrospectiveAnswer): Html {
		return row([
			numberCell(retrospectiveLink(this.#project, number), number),
			cell(workItemLink(this.#project, item), idValue(item)),
			cell(`session ${session}`, session),
			timeCell(this.#times.clockTime(startedAt), startedAt),
			cell(
				html`${statusMark(status)}${heldLine(status, heldBy)}`,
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

// Under "started": who holds it, or that none does.
export function heldLine(
	status: RetrospectiveAnswer["status"],
	heldBy?: number,
): Html {
	if (status !== "started") {
		return html``;
	}
	return mutedLine(
		heldBy === undefined ? "not held" : `held by session ${heldBy}`,
	);
}

// Due, the newest under way, or neither. Only the newest can be under way: an
// older one brought back is started too, and shows in the table alone.
function dueLine(
	retrospectives: readonly RetrospectiveAnswer[],
	due?: RetrospectiveDueAnswer,
): string {
	if (due !== undefined) {
		return `A retrospective is due: ${dueSignsText(due)}.`;
	}
	const newest = retrospectives.at(-1);
	if (newest?.status !== "started") {
		return "No retrospective is due.";
	}
	return newest.heldBy === undefined
		? `Retrospective ${newest.number} is under way and not held.`
		: `Retrospective ${newest.number} is under way, held by session ${newest.heldBy}.`;
}
