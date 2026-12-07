import { rateText } from "../retrospective-words.ts";
import { shortCommitId } from "./commit-text.ts";
import { type Html, html } from "./html.ts";
import { cell, mutedLine, numberCell, wideCell } from "./quality-cells.ts";
import { type Column, row, subHead, tableOf } from "./quality-table.ts";
import { countedText } from "./quality-text.ts";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
	SuggestionState,
} from "./retrospectives-answer.ts";

const HEADING = "Suggestions";
const EMPTY_LINE = "No suggestion yet.";

const COLUMNS: readonly Column[] = [
	{ name: "Number", isNumber: true },
	{ name: "Suggestion" },
	{ name: "Kind" },
	{ name: "Made by" },
	{ name: "State" },
	{ name: "Commit" },
	{ name: "Before" },
	{ name: "After" },
];

const STATE_WORDS: Readonly<Record<SuggestionState, string>> = {
	made: "made",
	"in-effect": "in effect",
	helped: "helped",
	withdrawn: "withdrawn",
};

// The part of the section Retrospectives on the suggestions: its label, and
// a row for each suggestion in the order of their numbers. A number is written
// as the agents' text writes it, with no thousands separated; a count of work
// items or of findings has its thousands separated. The page judges no figure.
export function suggestionsPart(
	suggestions: readonly SuggestionAnswer[],
): Html {
	return html`${subHead(HEADING)}
${suggestionsTable(suggestions)}`;
}

function suggestionsTable(suggestions: readonly SuggestionAnswer[]): Html {
	if (suggestions.length === 0) {
		return html`<p class="muted">${EMPTY_LINE}</p>`;
	}
	return tableOf(COLUMNS, suggestions.map(suggestionRow));
}

// A withdrawn suggestion that was in effect keeps its commit: it is where its
// change was made.
function suggestionRow(suggestion: SuggestionAnswer): Html {
	const { number, text, why, kindName, retrospective, state, commit, figure } =
		suggestion;
	return row([
		numberCell(`${number}`),
		wideCell(html`${text}${whyLine(why)}`),
		cell(kindName),
		cell(`retrospective ${retrospective}`),
		cell(STATE_WORDS[state]),
		cell(commit === undefined ? "" : shortCommitId(commit)),
		cell(figure === undefined ? "" : beforeText(figure.before)),
		cell(figure === undefined ? "" : afterHtml(figure.after)),
	]);
}

function whyLine(why?: string): Html {
	return why === undefined ? html`` : mutedLine(`Why: ${why}`);
}

// Such as "2.1 on 10 work items", or "no work item".
function beforeText({
	workItems,
	findings,
}: SuggestionFigureAnswer["before"]): string {
	return workItems === 0 ? "no work item" : rateOnText(findings, workItems);
}

// Such as "0.8 on 5 work items", with the findings not sorted yet on a line of
// their own, or "none yet". The findings not sorted are those of the work
// items after, so with none after there are none.
function afterHtml({
	workItems,
	findings,
	unsorted,
}: SuggestionFigureAnswer["after"]): Html | string {
	if (workItems === 0) {
		return "none yet";
	}
	return html`${rateOnText(findings, workItems)}${unsortedLine(unsorted)}`;
}

function unsortedLine(unsorted: number): Html {
	return unsorted === 0
		? html``
		: mutedLine(
				`${countedText(unsorted, "finding", "findings")} not sorted yet`,
			);
}

// The rate stands with its count of work items, as every rate of a page does.
function rateOnText(findings: number, workItems: number): string {
	const counted = countedText(workItems, "work item", "work items");
	return `${rateText(findings, workItems)} on ${counted}`;
}
