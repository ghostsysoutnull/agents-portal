import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { mutedLine } from "./quality-cells.ts";
import type { JudgedAnswer } from "./retrospective-detail-answer.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
} from "./retrospectives-answer.ts";
import {
	afterText,
	beforeText,
	NONE_AS_JUDGED,
	unsortedText,
} from "./suggestion-figure-words.ts";
import { suggestionsTable } from "./suggestions-part.ts";

const NO_SUGGESTION = "It made no suggestion.";
const NO_JUDGEMENT = "It judged no suggestion of an earlier retrospective.";

// "Suggestions": those the retrospective made, as the Quality page shows them.
// A state the retrospective set itself has no line of who set it.
export function suggestionsSection(
	suggestions: readonly SuggestionAnswer[],
	project: string,
	own: number,
): Html {
	const shown = suggestions.map(({ stateSetBy, ...rest }) =>
		stateSetBy === undefined || stateSetBy === own
			? rest
			: { ...rest, stateSetBy },
	);
	return panel(
		html`Suggestions`,
		suggestionsTable(shown, { project, emptyLine: NO_SUGGESTION }),
	);
}

// "Judged": the suggestions of earlier retrospectives that it judged.
export function judgedSection(
	judged: readonly JudgedAnswer[],
	project: string,
): Html {
	if (judged.length === 0) {
		return panel(html`Judged`, html`<p class="muted">${NO_JUDGEMENT}</p>`);
	}
	return panel(
		html`Judged`,
		html`<ul>${judged.map((entry) => judgedLine(entry, project))}</ul>`,
	);
}

// Such as "Suggestion 4, made by retrospective 2: the text (a kind): helped".
function judgedLine(
	{
		suggestion,
		text,
		kindName,
		retrospective,
		state,
		why,
		figure,
	}: JudgedAnswer,
	project: string,
): Html {
	const whyLine = why === undefined ? html`` : mutedLine(`Why: ${why}`);
	return html`<li>Suggestion ${suggestion}, made by retrospective ${retrospectiveLink(project, retrospective)}: ${text} <span class="muted">(${kindName})</span>. Judged ${state}.${whyLine}${mutedLine(judgedFigureText(figure))}</li>
`;
}

// Such as "When judged: 1.9 on 10 work items before, 0.2 on 10 work items
// after, 2 findings not sorted yet."
function judgedFigureText({ before, after }: SuggestionFigureAnswer): string {
	const unsorted = unsortedText(after);
	const unsortedPart = unsorted === "" ? "" : `, ${unsorted}`;
	return `When judged: ${beforeText(before)} before, ${afterText(after, NONE_AS_JUDGED)} after${unsortedPart}.`;
}
