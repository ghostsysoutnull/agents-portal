import { shortCommitId } from "./commit-text.ts";
import { type Html, html } from "./html.ts";
import { cell, mutedLine, numberCell, wideCell } from "./quality-cells.ts";
import { type Column, row, subHead, tableOf } from "./quality-table.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
	SuggestionState,
} from "./retrospectives-answer.ts";
import { type SortValue, wordValue } from "./sort-value.ts";
import {
	afterText,
	beforeText,
	NONE_AS_JUDGED,
	NONE_YET,
	unsortedText,
} from "./suggestion-figure-words.ts";

const HEADING = "Suggestions";
const EMPTY_LINE = "No suggestion yet.";
const WHEN_JUDGED = "when judged";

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
	project: string,
): Html {
	return html`${subHead(HEADING)}
${suggestionsTable(suggestions, { project, emptyLine: EMPTY_LINE })}`;
}

type TableLook = {
	readonly project: string;
	readonly emptyLine: string;
};

// The table alone, for a page that has a heading of its own.
export function suggestionsTable(
	suggestions: readonly SuggestionAnswer[],
	{ project, emptyLine }: TableLook,
): Html {
	if (suggestions.length === 0) {
		return html`<p class="muted">${emptyLine}</p>`;
	}
	return tableOf(
		COLUMNS,
		suggestions.map((suggestion) => suggestionRow(suggestion, project)),
	);
}

// A withdrawn suggestion that was in effect keeps its commit: it is where its
// change was made.
function suggestionRow(suggestion: SuggestionAnswer, project: string): Html {
	const {
		number,
		text,
		why,
		kindName,
		retrospective,
		state,
		commit,
		stateSetBy,
	} = suggestion;
	return row([
		numberCell(`${number}`, number),
		wideCell(html`${text}${whyLine(why)}`, wordValue(text)),
		cell(kindName, wordValue(kindName)),
		cell(`retrospective ${retrospective}`, retrospective),
		cell(
			html`${STATE_WORDS[state]}${setByLine(project, stateSetBy)}`,
			wordValue(STATE_WORDS[state]),
		),
		commitCell(commit),
		...figureCells(suggestion),
	]);
}

function setByLine(project: string, stateSetBy?: number): Html {
	if (stateSetBy === undefined) {
		return html``;
	}
	return html`<div class="muted">set by retrospective ${retrospectiveLink(project, stateSetBy)}</div>`;
}

function commitCell(commit?: string): Html {
	if (commit === undefined) {
		return cell("");
	}
	const shortId = shortCommitId(commit);
	return cell(shortId, wordValue(shortId));
}

function whyLine(why?: string): Html {
	return why === undefined ? html`` : mutedLine(`Why: ${why}`);
}

// A suggestion that was judged shows its figure as judged, with the figure now
// after it when it has one; one in effect shows the figure now; one that was
// never in effect shows none.
function figureCells({ figure, figureJudged }: SuggestionAnswer): Html[] {
	if (figureJudged !== undefined) {
		return [
			figureCell(beforeText(figureJudged.before), figureJudged.before),
			figureCell(judgedAfter(figureJudged, figure), figureJudged.after),
		];
	}
	if (figure !== undefined) {
		return [
			figureCell(beforeText(figure.before), figure.before),
			figureCell(nowAfter(figure), figure.after),
		];
	}
	return [cell(""), cell("")];
}

function figureCell(
	content: Html | string,
	counts: { readonly workItems: number; readonly findings: number },
): Html {
	return cell(content, rateValue(counts));
}

// With no work item there is no rate, as the cell says.
function rateValue({
	workItems,
	findings,
}: {
	readonly workItems: number;
	readonly findings: number;
}): SortValue {
	return workItems === 0 ? undefined : findings / workItems;
}

function nowAfter({ after }: SuggestionFigureAnswer): Html {
	return html`${afterText(after, NONE_YET)}${unsortedLine(after)}`;
}

// The lines in order: the rate as judged, its findings not sorted, "when
// judged", then the figure now, if there is one, and its findings not sorted.
function judgedAfter(
	{ after }: SuggestionFigureAnswer,
	now?: SuggestionFigureAnswer,
): Html {
	return html`${afterText(after, NONE_AS_JUDGED)}${unsortedLine(after)}${mutedLine(WHEN_JUDGED)}${nowLines(now)}`;
}

function nowLines(now?: SuggestionFigureAnswer): Html {
	if (now === undefined) {
		return html``;
	}
	return html`${mutedLine(`now ${afterText(now.after, NONE_YET)}`)}${unsortedLine(now.after)}`;
}

function unsortedLine(after: SuggestionFigureAnswer["after"]): Html {
	const text = unsortedText(after);
	return text === "" ? html`` : mutedLine(text);
}
