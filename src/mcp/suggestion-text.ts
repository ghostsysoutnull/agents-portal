import { rateText } from "../retrospective-words.ts";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
	SuggestionsAnswer,
	SuggestionWrittenAnswer,
} from "./answers.ts";
import { withFullStop, writeCount, writeSection } from "./text.ts";

type State = SuggestionAnswer["state"];

// Such as: in effect with commit 1a2b...; a withdrawn one names no commit.
const STATE_WORDS: Readonly<
	Record<State, (commit: string | undefined) => string>
> = {
	made: () => "made",
	"in-effect": (commit) => `in effect with commit ${commit}`,
	helped: (commit) => `helped with commit ${commit}`,
	withdrawn: () => "withdrawn",
};

const STATE_SET_WORDS: Readonly<Record<State, string>> = {
	made: "made",
	"in-effect": "in effect",
	helped: "helped",
	withdrawn: "withdrawn",
};

// Such as: Suggestion 7 made, about kind 1, a rule with a gap. Then the
// suggestions.
export function writeSuggestionMade({
	suggestion,
	suggestions,
}: SuggestionWrittenAnswer): string {
	const { number, kind, kindName } = suggestion;
	const madeLine = `Suggestion ${number} made, about kind ${kind}, ${withFullStop(kindName)}`;
	return [madeLine, ...writeSuggestionLines({ suggestions })].join("\n");
}

// Such as: Suggestion 7 is in effect now. Then the suggestions.
export function writeStateSet({
	suggestion,
	suggestions,
}: SuggestionWrittenAnswer): string {
	const { number, state } = suggestion;
	const stateLine = `Suggestion ${number} is ${STATE_SET_WORDS[state]} now.`;
	return [stateLine, ...writeSuggestionLines({ suggestions })].join("\n");
}

export function writeSuggestionLines({
	suggestions,
}: SuggestionsAnswer): string[] {
	return writeSection("Suggestions", suggestions.map(writeSuggestion));
}

// The briefing's list, with no line at all when none is watched.
export function writeSuggestionsWatched(
	watched: readonly SuggestionAnswer[] | undefined,
): string[] {
	if (watched === undefined) {
		return [];
	}
	return writeSection("Suggestions still watched", watched.map(writeWatched));
}

// Such as: Suggestion 7, by retrospective 2, kind 1, in effect with commit
// 1a2b... (2.1 for each work item before, 0.8 after, on 5 work items): The
// brief says what a missing field gets. Then why, on a line of its own.
function writeSuggestion(suggestion: SuggestionAnswer): string {
	const { number, retrospective, kind, state, commit, text, why } = suggestion;
	const words = STATE_WORDS[state](commit);
	const line = `Suggestion ${number}, by retrospective ${retrospective}, kind ${kind}, ${words}${writeFigure(suggestion)}: ${text}`;
	return why === undefined ? line : `${line}\n  Why: ${why}`;
}

// Such as: Suggestion 7, a rule with a gap (2.1 for each work item before,
// 0.8 after, on 5 work items): The brief says what a missing field gets.
function writeWatched(suggestion: SuggestionAnswer): string {
	const { number, kindName, text } = suggestion;
	return `Suggestion ${number}, ${kindName}${writeFigure(suggestion)}: ${text}`;
}

// In brackets after a space, or nothing when it has neither figure. One in
// effect has the figure now alone; a withdrawn one that was in effect the
// figure as judged alone; a helped one both, the figure now after.
function writeFigure({ figure, figureJudged }: SuggestionAnswer): string {
	if (figureJudged === undefined) {
		return figure === undefined ? "" : ` (${writeWhole(figure)})`;
	}
	const now = figure === undefined ? "" : `; ${writeAfter(figure.after)}, now`;
	return ` (${writeWhole(figureJudged)}, when judged${now})`;
}

// Such as: 2.1 for each work item before, 0.8 after, on 5 work items.
function writeWhole({ before, after }: SuggestionFigureAnswer): string {
	return `${writeBefore(before)}, ${writeAfter(after)}`;
}

function writeBefore({
	workItems,
	findings,
}: SuggestionFigureAnswer["before"]): string {
	return workItems === 0
		? "no work item before"
		: `${rateText(findings, workItems)} for each work item before`;
}

function writeAfter({
	workItems,
	findings,
	unsorted,
}: SuggestionFigureAnswer["after"]): string {
	const part =
		workItems === 0
			? "none after yet"
			: `${rateText(findings, workItems)} after, on ${writeCount(workItems, "work item", "work items")}`;
	return unsorted === 0
		? part
		: `${part}, ${writeCount(unsorted, "finding", "findings")} not sorted yet`;
}
