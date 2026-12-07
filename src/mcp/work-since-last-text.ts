import { lengthText } from "../length-text.ts";
import { costOf, moneyText } from "../money-text.ts";
import { sinceText } from "../retrospective-words.ts";
import { sum } from "../sum.ts";
import type {
	DefectWithCauseAnswer,
	FinishedWorkItemAnswer,
	WorkSinceLastAnswer,
} from "./answers.ts";
import { withFullStop, writeCount, writeSection } from "./text.ts";

// The money, the working time and the findings of one work item finished, or
// of them all. The money and the time are absent when there is no data.
type Figures = Pick<
	FinishedWorkItemAnswer,
	"costUsd" | "workingMs" | "faultsCaught" | "findingsRejected"
>;

type WithData = FinishedWorkItemAnswer & {
	readonly costUsd: number;
	readonly workingMs: number;
};

// The defects with a cause, then the work items finished, since the
// retrospective the period starts at.
export function writeWorkSinceLastLines(
	sinceLast: WorkSinceLastAnswer,
): string[] {
	const since = sinceText(sinceLast.retrospective);
	return [
		...writeSection(
			`Defects with a cause ${since}`,
			sinceLast.defects.map(writeDefect),
		),
		...writeFinishedLines(`Work items finished ${since}`, sinceLast.workItems),
	];
}

// Such as: AP-143, A test fails now and then: caused by AP-116, An answer
// wakes the session.
function writeDefect({
	item,
	title,
	cause,
	causeTitle,
}: DefectWithCauseAnswer): string {
	return `${item}, ${title}: caused by ${cause}, ${withFullStop(causeTitle)}`;
}

// The heading's line holds the figures of the whole list.
function writeFinishedLines(
	heading: string,
	workItems: readonly FinishedWorkItemAnswer[],
): string[] {
	if (workItems.length === 0) {
		return writeSection(heading, []);
	}
	const withData = workItems.filter(hasData);
	const inAll = writeInAll(workItems.length, withData.length);
	const figures = writeFigures(figuresOfAll(workItems, withData));
	return [
		`${heading}, ${inAll}: ${figures}.`,
		...workItems.map((workItem) => `- ${writeFinished(workItem)}`),
	];
}

// Such as: 3 in all, 1 with no data.
function writeInAll(count: number, withData: number): string {
	const noData = count - withData;
	return noData === 0
		? `${count} in all`
		: `${count} in all, ${noData} with no data`;
}

function hasData(workItem: FinishedWorkItemAnswer): workItem is WithData {
	return workItem.costUsd !== undefined && workItem.workingMs !== undefined;
}

// The money and the time are those of the work items with data.
function figuresOfAll(
	workItems: readonly FinishedWorkItemAnswer[],
	withData: readonly WithData[],
): Figures {
	return {
		...(withData.length === 0
			? {}
			: {
					costUsd: costOf(withData),
					workingMs: sum(withData.map(({ workingMs }) => workingMs)),
				}),
		faultsCaught: sum(workItems.map(({ faultsCaught }) => faultsCaught)),
		findingsRejected: sum(
			workItems.map(({ findingsRejected }) => findingsRejected),
		),
	};
}

// Such as: AP-126, feature, $4.12, 1 h 20 min working, 16 faults, 1
// rejected: Suggestions are made and judged.
function writeFinished(workItem: FinishedWorkItemAnswer): string {
	const { item, kind, title } = workItem;
	return `${item}, ${kind}, ${writeFigures(workItem)}: ${withFullStop(title)}`;
}

// Such as: $4.12, 1 h 20 min working, 16 faults, 1 rejected.
function writeFigures(figures: Figures): string {
	return [
		writeSpend(figures),
		writeFaults(figures.faultsCaught),
		...writeRejected(figures.findingsRejected),
	].join(", ");
}

function writeSpend({ costUsd, workingMs }: Figures): string {
	return costUsd === undefined || workingMs === undefined
		? "no data"
		: `${moneyText(costUsd)}, ${lengthText(workingMs)} working`;
}

function writeFaults(faultsCaught: number): string {
	return faultsCaught === 0
		? "no fault"
		: writeCount(faultsCaught, "fault", "faults");
}

// Left out at 0.
function writeRejected(findingsRejected: number): string[] {
	return findingsRejected === 0 ? [] : [`${findingsRejected} rejected`];
}
