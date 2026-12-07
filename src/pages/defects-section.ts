import { lengthText } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import {
	cell,
	modelAndEffortCell,
	mutedLine,
	numberCell,
	timeCell,
	wideCell,
} from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { NO_DATA } from "./quality-text.ts";
import { idValue, valueUnlessZero, wordValue } from "./sort-value.ts";
import type { TimeText } from "./time-text.ts";
import type { DefectRowAnswer } from "./totals-answer.ts";
import { workItemLink } from "./work-item-link.ts";
import { statusPillCell, stripRowTag } from "./work-item-pills.ts";

const PLAN: SectionPlan = {
	heading: "Defects",
	emptyLine: "No defect was found in this period.",
	columns: [
		{ name: "Id" },
		{ name: "Title" },
		{ name: "Status" },
		{ name: "Found" },
		{ name: "Cause" },
		{ name: "Cause's model and effort" },
		{ name: "Lived", isNumber: true },
		{ name: "Working time", isNumber: true },
		{ name: "Found to done", isNumber: true },
	],
};

// The defects found in the period, in the order of the answer, with how long
// each took to fix: the working time inside its claims, and the time from
// when it was found to when it was marked done.
export class DefectsSection {
	readonly #project: string;
	readonly #times: TimeText;

	constructor(project: string, times: TimeText) {
		this.#project = project;
		this.#times = times;
	}

	render(defects: readonly DefectRowAnswer[]): Html {
		return tableSection(
			PLAN,
			defects.map((defect) => this.#row(defect)),
		);
	}

	#row(defect: DefectRowAnswer): Html {
		const { time } = defect;
		const cells = [
			cell(workItemLink(this.#project, defect.id), idValue(defect.id)),
			wideCell(defect.title, wordValue(defect.title)),
			statusPillCell(defect.status, wordValue(defect.status)),
			timeCell(this.#times.clockTime(defect.foundAt), defect.foundAt),
			wideCell(
				this.#causeText(defect),
				defect.cause === undefined ? undefined : idValue(defect.cause),
			),
			causeModelCell(defect),
			numberCell(optionalLength(time.livedMs), time.livedMs),
			numberCell(
				time.workingMs === 0 ? NO_DATA : lengthText(time.workingMs),
				valueUnlessZero(time.workingMs),
			),
			numberCell(optionalLength(time.elapsedMs), time.elapsedMs),
		];
		return row(cells, stripRowTag(defect.status));
	}

	// The cause's id, linked, and its title, or "unknown" for none.
	#causeText({ cause, causeTitle }: DefectRowAnswer): Html | string {
		if (cause === undefined) {
			return "unknown";
		}
		const link = workItemLink(this.#project, cause);
		return causeTitle === undefined ? link : html`${link} ${causeTitle}`;
	}
}

// "mixed" is on a line of its own. A defect with no cause has an empty cell.
function causeModelCell(defect: DefectRowAnswer): Html {
	if (defect.cause === undefined) {
		return cell("");
	}
	const mixedLine = defect.causeMixed === true ? mutedLine("mixed") : html``;
	const side = { model: defect.causeModel, effort: defect.causeEffort };
	return modelAndEffortCell(side, mixedLine);
}

function optionalLength(lengthMs?: number): string {
	return lengthMs === undefined ? "" : lengthText(lengthMs);
}
