import { rateText } from "../retrospective-words.ts";
import { countedText } from "./quality-text.ts";
import type { SuggestionFigureAnswer } from "./retrospectives-answer.ts";

export const NONE_YET = "none yet";
export const NONE_AS_JUDGED = "none";

type Before = SuggestionFigureAnswer["before"];
type After = SuggestionFigureAnswer["after"];

// The words of a suggestion's figure, the same in the table of suggestions and
// in the line of a judgement. The page divides: the answer has counts.

// Such as "2.1 on 10 work items", or "no work item".
export function beforeText({ workItems, findings }: Before): string {
	return workItems === 0 ? "no work item" : rateOnText(findings, workItems);
}

// Such as "0.8 on 5 work items", or `none` when no work item came after: the
// figure now says NONE_YET, a figure as judged NONE_AS_JUDGED.
export function afterText(
	{ workItems, findings }: After,
	none: string,
): string {
	return workItems === 0 ? none : rateOnText(findings, workItems);
}

// Such as "2 findings not sorted yet", empty for none. The findings not sorted
// are those of the work items after, so with none after there are none.
export function unsortedText({ workItems, unsorted }: After): string {
	return workItems === 0 || unsorted === 0
		? ""
		: `${countedText(unsorted, "finding", "findings")} not sorted yet`;
}

// The rate stands with its count of work items, as every rate of a page does.
function rateOnText(findings: number, workItems: number): string {
	const counted = countedText(workItems, "work item", "work items");
	return `${rateText(findings, workItems)} on ${counted}`;
}
