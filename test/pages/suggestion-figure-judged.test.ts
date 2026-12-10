import assert from "node:assert/strict";
import { test } from "node:test";
import type { JudgedAnswer } from "../../src/pages/retrospective-detail-answer.ts";
import { judgedSection } from "../../src/pages/retrospective-suggestions-section.ts";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
} from "../../src/pages/retrospectives-answer.ts";
import {
	NO_RETROSPECTIVES,
	pageOfReading,
	sectionOf,
	suggestionRowsOf,
	suggestionsPartOf,
} from "./quality-portals.ts";

// The figure as judged on the two pages. The rules are in
// docs/design/retrospective.md, "The two pages show the figure as judged
// (AP-250)". The answers are written by hand.

const HEADING = "Retrospectives";

function figure(
	before: SuggestionFigureAnswer["before"],
	after: SuggestionFigureAnswer["after"],
): SuggestionFigureAnswer {
	return { before, after };
}

const AS_JUDGED = figure(
	{ workItems: 10, findings: 19 },
	{ workItems: 10, findings: 2, unsorted: 0 },
);
const NOW = figure(
	{ workItems: 10, findings: 17 },
	{ workItems: 77, findings: 69, unsorted: 35 },
);

function suggestion(overrides: Partial<SuggestionAnswer>): SuggestionAnswer {
	return {
		number: 1,
		retrospective: 1,
		kindName: "a rule with a gap",
		text: "Change a rule.",
		state: "helped",
		commit: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b",
		...overrides,
	};
}

function tableOf(suggestions: readonly SuggestionAnswer[]): string {
	const page = pageOfReading({ ...NO_RETROSPECTIVES, suggestions });
	return suggestionsPartOf(sectionOf(page, HEADING));
}

function figureCellsOf(written: SuggestionAnswer): string[] | undefined {
	return suggestionRowsOf(
		sectionOf(
			pageOfReading({ ...NO_RETROSPECTIVES, suggestions: [written] }),
			HEADING,
		),
	)[0]?.slice(6);
}

// The four rows of the table

test("a suggestion in effect shows the figure now in both cells", () => {
	assert.deepEqual(
		figureCellsOf(suggestion({ state: "in-effect", figure: NOW })),
		[
			"1.7 on 10 work items",
			"0.9 on 77 work items | 35 findings not sorted yet",
		],
	);
});

test("a suggestion withdrawn after it was in effect shows its figure as judged, then when judged", () => {
	assert.deepEqual(
		figureCellsOf(suggestion({ state: "withdrawn", figureJudged: AS_JUDGED })),
		["1.9 on 10 work items", "0.2 on 10 work items | when judged"],
	);
});

test("a helped suggestion shows its figure as judged, then the figure now on lines of its own", () => {
	assert.deepEqual(
		figureCellsOf(suggestion({ figureJudged: AS_JUDGED, figure: NOW })),
		[
			"1.9 on 10 work items",
			"0.2 on 10 work items | when judged | now 0.9 on 77 work items | 35 findings not sorted yet",
		],
	);
});

test("a suggestion made, or withdrawn from made, has empty Before and After", () => {
	assert.deepEqual(figureCellsOf(suggestion({ state: "made" })), ["", ""]);
	assert.deepEqual(figureCellsOf(suggestion({ state: "withdrawn" })), ["", ""]);
});

// The lines of After

test("the findings not sorted of the figure as judged stand before when judged, those of the figure now after now", () => {
	const sorted = figure(
		{ workItems: 10, findings: 19 },
		{ workItems: 10, findings: 2, unsorted: 2 },
	);

	const [, after] = figureCellsOf(
		suggestion({ figureJudged: sorted, figure: NOW }),
	) ?? ["", ""];

	assert.equal(
		after,
		"0.2 on 10 work items | 2 findings not sorted yet | when judged | now 0.9 on 77 work items | 35 findings not sorted yet",
	);
});

test("a figure as judged with none after reads none, and the figure now with none after reads now none yet", () => {
	const noneAfter = figure(
		{ workItems: 10, findings: 19 },
		{ workItems: 0, findings: 0, unsorted: 0 },
	);

	const [, after] = figureCellsOf(
		suggestion({ figureJudged: noneAfter, figure: noneAfter }),
	) ?? ["", ""];

	assert.equal(after, "none | when judged | now none yet");
});

test("a figure as judged with no work item before reads no work item", () => {
	const none = figure(
		{ workItems: 0, findings: 0 },
		{ workItems: 1, findings: 1, unsorted: 0 },
	);

	assert.equal(
		figureCellsOf(suggestion({ figureJudged: none }))?.[0],
		"no work item",
	);
});

test("a count of a thousand or more has its thousands separated in a figure as judged", () => {
	const big = figure(
		{ workItems: 1204, findings: 2408 },
		{ workItems: 1000, findings: 0, unsorted: 1204 },
	);

	assert.deepEqual(figureCellsOf(suggestion({ figureJudged: big })), [
		"2.0 on 1,204 work items",
		"0.0 on 1,000 work items | 1,204 findings not sorted yet | when judged",
	]);
});

test("the lines after the first are muted, and the first is not", () => {
	const part = tableOf([suggestion({ figureJudged: AS_JUDGED, figure: NOW })]);

	assert.match(
		part,
		/<td data-sort="0\.2">0\.2 on 10 work items<div class="muted">when judged<\/div><div class="muted">now 0\.9 on 77 work items<\/div><div class="muted">35 findings not sorted yet<\/div><\/td>/,
	);
});

// What a click orders by

test("a click orders Before and After by the rate of the figure as judged", () => {
	const part = tableOf([suggestion({ figureJudged: AS_JUDGED, figure: NOW })]);

	assert.match(part, /<td data-sort="1\.9">1\.9 on 10 work items<\/td>/);
	assert.match(part, /<td data-sort="0\.2">0\.2 on 10 work items</);
});

test("a figure as judged with no work item has no value to order by", () => {
	const none = figure(
		{ workItems: 0, findings: 0 },
		{ workItems: 0, findings: 0, unsorted: 0 },
	);

	const part = tableOf([suggestion({ figureJudged: none, figure: NOW })]);

	assert.doesNotMatch(part, /data-sort="[0-9.]+">no work item/);
	assert.doesNotMatch(part, /data-sort="[0-9.]+">none</);
});

// Judged

function entry(overrides: Partial<JudgedAnswer>): JudgedAnswer {
	return {
		suggestion: 1,
		text: "Say the case.",
		kindName: "Gap",
		retrospective: 1,
		state: "helped",
		why: "Fewer gaps.",
		figure: AS_JUDGED,
		...overrides,
	};
}

function judgedMarkup(entries: readonly JudgedAnswer[]): string {
	return judgedSection(entries, "AP").toString();
}

test("an entry of Judged has a muted line with its figure after its why", () => {
	assert.match(
		judgedMarkup([entry({})]),
		/Why: Fewer gaps\.<\/div><div class="muted">When judged: 1\.9 on 10 work items before, 0\.2 on 10 work items after\.<\/div>/,
	);
});

test("an entry with no work item before reads no work item before, and with none after none after", () => {
	const none = figure(
		{ workItems: 0, findings: 0 },
		{ workItems: 0, findings: 0, unsorted: 0 },
	);

	assert.match(
		judgedMarkup([entry({ figure: none })]),
		/When judged: no work item before, none after\./,
	);
});

test("an entry with findings not sorted names them before the full stop, 1 and 2", () => {
	const one = figure(
		{ workItems: 10, findings: 19 },
		{ workItems: 10, findings: 2, unsorted: 1 },
	);
	const two = figure(
		{ workItems: 10, findings: 19 },
		{ workItems: 10, findings: 2, unsorted: 2 },
	);

	const markup = judgedMarkup([
		entry({ figure: one }),
		entry({ suggestion: 2, figure: two }),
	]);

	assert.match(markup, /after, 1 finding not sorted yet\./);
	assert.match(markup, /after, 2 findings not sorted yet\./);
});

test("an entry with no why has the figure line in the place of the why", () => {
	const { why: _why, ...withoutWhy } = entry({});

	assert.match(
		judgedMarkup([withoutWhy]),
		/Judged helped\.<div class="muted">When judged: 1\.9/,
	);
	assert.doesNotMatch(judgedMarkup([withoutWhy]), /Why:/);
});

test("a suggestion judged twice shows in each entry the figure of its own judgement", () => {
	const later = figure(
		{ workItems: 10, findings: 5 },
		{ workItems: 4, findings: 8, unsorted: 0 },
	);

	const markup = judgedMarkup([
		entry({ state: "helped" }),
		entry({ state: "withdrawn", figure: later }),
	]);

	assert.match(markup, /When judged: 1\.9 on 10 work items before, 0\.2 on 10/);
	assert.match(markup, /When judged: 0\.5 on 10 work items before, 2\.0 on 4/);
});
