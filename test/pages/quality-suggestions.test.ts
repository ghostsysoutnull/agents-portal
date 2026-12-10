import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	SuggestionAnswer,
	SuggestionFigureAnswer,
} from "../../src/pages/retrospectives-answer.ts";
import { type Portal, portalWithTwoSessions, task } from "../api/portal.ts";
import {
	headsOf,
	makeKind,
	NO_RETROSPECTIVES,
	pageOfReading,
	qualityPage,
	recordFault,
	sectionOf,
	setSuggestionState,
	sortFindings,
	startRetrospective,
	suggest,
	suggestionRowsOf,
	suggestionsPartOf,
} from "./quality-portals.ts";

// The table of suggestions in the section Retrospectives. The rules are in
// docs/design/retrospective.md, "The Quality page and the feed, second part
// (AP-142)". The portal of each test has AP's tasks AP-1 and AP-2 and its
// sessions 1 and 2.

const HEADING = "Retrospectives";
const COMMIT = "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b";
const SHORT_COMMIT = "1a2b3c4";

async function sectionAt(portal: Portal): Promise<string> {
	return sectionOf(await qualityPage(portal), HEADING);
}

// Session 2 creates and claims a task, the reviewer finds so many faults in
// it, and session 2 finishes it. Answers its id.
async function finishTaskWithFaults(
	portal: Portal,
	faults: number,
): Promise<string> {
	const { body } = await portal.post("/projects/AP/items", {
		...task("A task"),
		session: 2,
		claim: true,
	});
	const item: string = body.item.id;
	for (let found = 0; found < faults; found++) {
		await recordFault(portal, item);
	}
	await portal.post(`/projects/AP/items/${item}/finish`, { session: 2 });
	return item;
}

// Two tasks finished with 1 and 2 faults, AP-3 and AP-4, then session 1
// starts retrospective 1, AP-5, makes the kind 1, "a rule with a gap", and
// sorts the three faults under it.
async function portalUnderWay(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await finishTaskWithFaults(portal, 1);
	await finishTaskWithFaults(portal, 2);
	await startRetrospective(portal);
	await makeKind(portal, "a rule with a gap");
	await sortFindings(portal, [
		{ item: "AP-3", number: 1, kind: 1 },
		{ item: "AP-4", number: 1, kind: 1 },
		{ item: "AP-4", number: 2, kind: 1 },
	]);
	return portal;
}

// Session 1 closes retrospective 1, AP-5, and starts retrospective 2.
async function nextRetrospective(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/items/AP-5/finish", { session: 1 });
	await startRetrospective(portal);
}

function suggestion(overrides: Partial<SuggestionAnswer>): SuggestionAnswer {
	return {
		number: 1,
		retrospective: 1,
		kindName: "a rule with a gap",
		text: "Change a rule.",
		state: "in-effect",
		commit: COMMIT,
		...overrides,
	};
}

function figure(
	before: SuggestionFigureAnswer["before"],
	after: SuggestionFigureAnswer["after"],
): SuggestionFigureAnswer {
	return { before, after };
}

// The cells Before and After of a suggestion written by hand with the figure.
function figureCellsOf(written: SuggestionFigureAnswer): string[] | undefined {
	return rowsOfReading([suggestion({ figure: written })])[0]?.slice(6);
}

function rowsOfReading(suggestions: readonly SuggestionAnswer[]): string[][] {
	const page = pageOfReading({ ...NO_RETROSPECTIVES, suggestions });
	return suggestionRowsOf(sectionOf(page, HEADING));
}

// Where the table stands

test("the suggestions stand under their heading after the table of retrospectives and before Kinds of fault", async () => {
	const portal = await portalUnderWay();

	const section = await sectionAt(portal);

	assert.match(
		section,
		/<\/table><\/div>\n<div class="sub-head">Suggestions<\/div>\n<p class="muted">No suggestion yet\.<\/p>\n<div class="sub-head">Kinds of fault<\/div>/,
	);
});

test("with no retrospective the suggestions stand after its line and before Kinds of fault", async () => {
	const portal = await portalWithTwoSessions();

	const section = await sectionAt(portal);

	assert.match(
		section,
		/<p class="muted">No retrospective yet\.<\/p>\n<div class="sub-head">Suggestions<\/div>\n<p class="muted">No suggestion yet\.<\/p>\n<div class="sub-head">Kinds of fault<\/div>/,
	);
});

test("with no suggestion the part is the muted line that says so, with no table", async () => {
	const portal = await portalUnderWay();

	const part = suggestionsPartOf(await sectionAt(portal));

	assert.match(part, /<p class="muted">No suggestion yet\.<\/p>/);
	assert.doesNotMatch(part, /<table>/);
});

test("the table of suggestions has its heads in order, the number standing right", async () => {
	const portal = await portalUnderWay();
	await suggest(portal, "Change a rule.");

	const part = suggestionsPartOf(await sectionAt(portal));

	assert.deepEqual(
		headsOf(part).map(({ text, standsRight }) => [text, standsRight]),
		[
			["Number", true],
			["Suggestion", false],
			["Kind", false],
			["Made by", false],
			["State", false],
			["Commit", false],
			["Before", false],
			["After", false],
		],
	);
});

// The rows from a real record

test("a suggestion made has its number, text, kind and retrospective, and empty cells of commit and figure", async () => {
	const portal = await portalUnderWay();

	await suggest(portal, "The brief says what a missing field gets.");

	assert.deepEqual(suggestionRowsOf(await sectionAt(portal)), [
		[
			"1",
			"The brief says what a missing field gets.",
			"a rule with a gap",
			"retrospective 1",
			"made",
			"",
			"",
			"",
		],
	]);
});

test("a suggestion in effect has its short commit as text, its figure before, and none yet after", async () => {
	const portal = await portalUnderWay();
	await suggest(portal, "Change a rule.");

	await setSuggestionState(portal, 1, { state: "in-effect", commit: COMMIT });

	const section = await sectionAt(portal);
	assert.deepEqual(suggestionRowsOf(section), [
		[
			"1",
			"Change a rule.",
			"a rule with a gap",
			"retrospective 1",
			"in effect",
			SHORT_COMMIT,
			"1.5 on 2 work items",
			"none yet",
		],
	]);
	assert.doesNotMatch(suggestionsPartOf(section), /<a /);
});

test("a work item first claimed after it took effect counts after, with its findings not sorted yet on a muted line", async () => {
	const portal = await portalUnderWay();
	await suggest(portal, "Change a rule.");
	await setSuggestionState(portal, 1, { state: "in-effect", commit: COMMIT });

	await finishTaskWithFaults(portal, 1);

	const section = await sectionAt(portal);
	assert.equal(
		suggestionRowsOf(section)[0]?.[7],
		"0.0 on 1 work item | 1 finding not sorted yet",
	);
	assert.match(
		suggestionsPartOf(section),
		/<td data-sort="0">0\.0 on 1 work item<div class="muted">1 finding not sorted yet<\/div><\/td>/,
	);
});

test("a suggestion judged helped by a later retrospective keeps its commit, and its why follows its text on a muted line", async () => {
	const portal = await portalUnderWay();
	await suggest(portal, "Change a rule.");
	await setSuggestionState(portal, 1, { state: "in-effect", commit: COMMIT });
	await nextRetrospective(portal);

	await setSuggestionState(portal, 1, {
		state: "helped",
		why: "The faults of its kind went down.",
	});

	const section = await sectionAt(portal);
	assert.deepEqual(suggestionRowsOf(section)[0], [
		"1",
		"Change a rule. | Why: The faults of its kind went down.",
		"a rule with a gap",
		"retrospective 1",
		"helped",
		SHORT_COMMIT,
		"1.5 on 2 work items",
		"none yet",
	]);
	assert.match(
		suggestionsPartOf(section),
		/<td class="wide" data-sort-word="change a rule\.">Change a rule\.<div class="muted">Why: The faults of its kind went down\.<\/div><\/td>/,
	);
});

// Until the page shows the figure as judged, which the next work item builds,
// a withdrawn suggestion has no figure for Before and After.
test("a suggestion withdrawn after it was in effect keeps its commit, and Before and After are empty", async () => {
	const portal = await portalUnderWay();
	await suggest(portal, "Change a rule.");
	await setSuggestionState(portal, 1, { state: "in-effect", commit: COMMIT });
	await nextRetrospective(portal);

	await setSuggestionState(portal, 1, {
		state: "withdrawn",
		why: "It changed nothing.",
	});

	assert.deepEqual(suggestionRowsOf(await sectionAt(portal))[0], [
		"1",
		"Change a rule. | Why: It changed nothing.",
		"a rule with a gap",
		"retrospective 1",
		"withdrawn",
		SHORT_COMMIT,
		"",
		"",
	]);
});

test("the suggestions stand in the order of their numbers, each with the kind and the retrospective that made it", async () => {
	const portal = await portalUnderWay();
	await makeKind(portal, "Reviewer blind spot");
	await suggest(portal, "First.", { kind: 2 });
	await suggest(portal, "Second.");
	await nextRetrospective(portal);

	await suggest(portal, "Third.", { kind: 2 });

	assert.deepEqual(
		suggestionRowsOf(await sectionAt(portal)).map((cells) => cells.slice(0, 4)),
		[
			["1", "First.", "Reviewer blind spot", "retrospective 1"],
			["2", "Second.", "a rule with a gap", "retrospective 1"],
			["3", "Third.", "Reviewer blind spot", "retrospective 2"],
		],
	);
});

// The figures written by hand

test("a figure reads its rate with one figure after the point and its count of work items", () => {
	assert.deepEqual(
		figureCellsOf(
			figure(
				{ workItems: 10, findings: 21 },
				{ workItems: 5, findings: 4, unsorted: 0 },
			),
		),
		["2.1 on 10 work items", "0.8 on 5 work items"],
	);
});

test("a whole rate reads 2.0, not 2, and 1 finding on 4 work items reads 0.3, halves rounded up", () => {
	assert.deepEqual(
		figureCellsOf(
			figure(
				{ workItems: 3, findings: 6 },
				{ workItems: 4, findings: 1, unsorted: 0 },
			),
		),
		["2.0 on 3 work items", "0.3 on 4 work items"],
	);
});

test("no work item before reads no work item, and none after reads none yet", () => {
	assert.deepEqual(
		figureCellsOf(
			figure(
				{ workItems: 0, findings: 0 },
				{ workItems: 0, findings: 0, unsorted: 0 },
			),
		),
		["no work item", "none yet"],
	);
});

test("one work item reads on 1 work item", () => {
	assert.deepEqual(
		figureCellsOf(
			figure(
				{ workItems: 1, findings: 2 },
				{ workItems: 1, findings: 0, unsorted: 0 },
			),
		),
		["2.0 on 1 work item", "0.0 on 1 work item"],
	);
});

test("findings not sorted yet are counted on a line of their own, 1 and 2", () => {
	const one = figureCellsOf(
		figure(
			{ workItems: 1, findings: 0 },
			{ workItems: 2, findings: 1, unsorted: 1 },
		),
	);
	const two = figureCellsOf(
		figure(
			{ workItems: 1, findings: 0 },
			{ workItems: 2, findings: 2, unsorted: 2 },
		),
	);

	assert.equal(one?.[1], "0.5 on 2 work items | 1 finding not sorted yet");
	assert.equal(two?.[1], "1.0 on 2 work items | 2 findings not sorted yet");
});

test("findings not sorted with no work item after read none yet alone", () => {
	assert.deepEqual(
		figureCellsOf(
			figure(
				{ workItems: 1, findings: 0 },
				{ workItems: 0, findings: 0, unsorted: 3 },
			),
		),
		["0.0 on 1 work item", "none yet"],
	);
});

test("numbers of a thousand or more have no thousands separated, and counts have theirs", () => {
	const rows = rowsOfReading([
		suggestion({
			number: 1204,
			retrospective: 1000,
			figure: figure(
				{ workItems: 1204, findings: 2408 },
				{ workItems: 1000, findings: 0, unsorted: 1204 },
			),
		}),
	]);

	assert.deepEqual(rows[0], [
		"1204",
		"Change a rule.",
		"a rule with a gap",
		"retrospective 1000",
		"in effect",
		SHORT_COMMIT,
		"2.0 on 1,204 work items",
		"0.0 on 1,000 work items | 1,204 findings not sorted yet",
	]);
});

test("the text, the kind and why are shown as given, escaped", () => {
	const rows = rowsOfReading([
		suggestion({
			text: "Keep `code` & <tags> as they are.",
			kindName: "a rule <with> a gap.",
			state: "helped",
			why: "It *helped*.",
		}),
	]);

	assert.deepEqual(rows[0]?.slice(1, 3), [
		"Keep `code` &amp; &lt;tags&gt; as they are. | Why: It *helped*.",
		"a rule &lt;with&gt; a gap.",
	]);
});

// What is muted

test("no suggestion's line, the line of why and the line of findings not sorted are muted, and nothing in the table is a mark", () => {
	const part = suggestionsPartOf(
		sectionOf(
			pageOfReading({
				...NO_RETROSPECTIVES,
				suggestions: [
					suggestion({
						state: "withdrawn",
						why: "It changed nothing.",
						figure: figure(
							{ workItems: 1, findings: 0 },
							{ workItems: 1, findings: 1, unsorted: 1 },
						),
					}),
				],
			}),
			HEADING,
		),
	);

	const muted = [...part.matchAll(/<div class="muted">([^<]*)<\/div>/g)].map(
		([, line]) => line,
	);
	assert.deepEqual(muted, [
		"Why: It changed nothing.",
		"1 finding not sorted yet",
	]);
	assert.doesNotMatch(part, /class="mark/);
	assert.match(
		suggestionsPartOf(sectionOf(pageOfReading(NO_RETROSPECTIVES), HEADING)),
		/<p class="muted">No suggestion yet\.<\/p>/,
	);
});
