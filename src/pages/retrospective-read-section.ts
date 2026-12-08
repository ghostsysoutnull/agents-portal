import { lengthText } from "../length-text.ts";
import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { panel } from "./panel.ts";
import { cell, numberCell, wideCell } from "./quality-cells.ts";
import { type Column, row, tableOf } from "./quality-table.ts";
import { NO_DATA } from "./quality-text.ts";
import type {
	DefectWithCauseAnswer,
	FinishedWorkItemAnswer,
	RetrospectiveDetailAnswer,
} from "./retrospective-detail-answer.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import { countText } from "./tokens-figure.ts";
import { workItemLink } from "./work-item-link.ts";

const NO_DEFECT = "No defect got its cause in this period.";
const NO_WORK_ITEM = "No work item was finished in this period.";

const COLUMNS: readonly Column[] = [
	{ name: "Work item" },
	{ name: "Kind" },
	{ name: "Money (estimate)", isNumber: true },
	{ name: "Working time", isNumber: true },
	{ name: "Faults caught", isNumber: true },
	{ name: "Findings rejected", isNumber: true },
];

// "What it read": the period, the defects that got a cause in it and the work
// items finished in it.
export class RetrospectiveReadSection {
	readonly #project: string;

	constructor(project: string) {
		this.#project = project;
	}

	render({ read }: Pick<RetrospectiveDetailAnswer, "read">): Html {
		return panel(
			html`What it read`,
			html`<p>${this.#periodLine(read.from)}</p>
${this.#defects(read.defects)}
${this.#workItems(read.workItems)}`,
		);
	}

	#periodLine(from?: number): Html {
		if (from === undefined) {
			return html`From the project's start to the start of this retrospective.`;
		}
		return html`From the start of retrospective ${retrospectiveLink(this.#project, from)} to the start of this one.`;
	}

	#defects(defects: readonly DefectWithCauseAnswer[]): Html {
		if (defects.length === 0) {
			return html`<p class="muted">${NO_DEFECT}</p>`;
		}
		return html`<ul>${defects.map((defect) => this.#defect(defect))}</ul>`;
	}

	#defect({ item, title, cause, causeTitle }: DefectWithCauseAnswer): Html {
		return html`<li>${workItemLink(this.#project, item)} ${title}, caused by ${workItemLink(this.#project, cause)} ${causeTitle}</li>
`;
	}

	#workItems(workItems: readonly FinishedWorkItemAnswer[]): Html {
		if (workItems.length === 0) {
			return html`<p class="muted">${NO_WORK_ITEM}</p>`;
		}
		return tableOf(
			COLUMNS,
			workItems.map((workItem) => this.#workItem(workItem)),
		);
	}

	#workItem(workItem: FinishedWorkItemAnswer): Html {
		const { item, title, kind, costUsd, workingMs } = workItem;
		return row([
			wideCell(html`${workItemLink(this.#project, item)} ${title}`),
			cell(kindMark(kind)),
			numberCell(costUsd === undefined ? NO_DATA : moneyText(costUsd)),
			numberCell(workingMs === undefined ? NO_DATA : lengthText(workingMs)),
			numberCell(countText(workItem.faultsCaught)),
			numberCell(countText(workItem.findingsRejected)),
		]);
	}
}
