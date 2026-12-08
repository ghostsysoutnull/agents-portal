import assert from "node:assert/strict";
import { test } from "node:test";
import { FindingsSection } from "../../src/pages/findings-section.ts";
import type { FindingAnswer } from "../../src/pages/item-answer.ts";
import { NO_PATH_LINKS } from "../../src/pages/path-links.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { noon } from "./item-answers.ts";

function sectionOf(findings: readonly FindingAnswer[]): string {
	const section = new FindingsSection(
		new TimeText("UTC", noon),
		"AP",
		NO_PATH_LINKS,
	);
	return section.render(findings, { usage: [], workingMs: 0 }).toString();
}

// The tally with each mark written as its word.
function tallyOf(findings: readonly FindingAnswer[]): string {
	const tally =
		/<p class="tally">(.*)<\/p>/.exec(sectionOf(findings))?.[1] ?? "";
	return tally.replace(/<span class="[^"]*">([^<]*)<\/span>/g, "$1");
}

function finding(foundBy: string, countsAgainst?: string): FindingAnswer {
	const base = {
		number: 1,
		at: noon,
		actor: { kind: "session", session: 1 } as const,
		foundBy,
		text: "A fault.",
	};
	return countsAgainst === undefined
		? { ...base, rejected: true }
		: { ...base, countsAgainst };
}

test("the heading of Findings has the count of the findings, rejected ones included", () => {
	const section = sectionOf([finding("reviewer", "main"), finding("reviewer")]);

	assert.match(
		section,
		/^<section class="panel"><h2>Findings <span class="count">2<\/span><\/h2>/,
	);
});

test("the tally is the first line, and the rework line follows it", () => {
	const section = sectionOf([finding("reviewer", "main")]);

	assert.match(
		section,
		/<div class="panel-body">\n<p class="tally">.*<\/p>\n<p>Rework, at least: none recorded\.<\/p>\n<table>/,
	);
});

test("the tally counts the findings against each name and by each finder, the largest first", () => {
	const tally = tallyOf([
		finding("reviewer", "developer"),
		finding("human", "main"),
		finding("reviewer", "main"),
	]);

	assert.equal(
		tally,
		"Counts against: main 2, developer 1. Found by: reviewer 2, human 1.",
	);
});

test("names of the same count stand in the order of the alphabet", () => {
	const tally = tallyOf([
		finding("tester", "main"),
		finding("reviewer", "developer"),
	]);

	assert.equal(
		tally,
		"Counts against: developer 1, main 1. Found by: reviewer 1, tester 1.",
	);
});

test("each name of the tally is a mark for who", () => {
	const section = sectionOf([finding("reviewer", "main")]);

	assert.match(
		section,
		/<p class="tally">Counts against: <span class="mark violet">main<\/span> 1\. Found by: <span class="mark amber">reviewer<\/span> 1\.<\/p>/,
	);
});

test("rejected findings are counted last of the first half, muted and no mark", () => {
	const section = sectionOf([
		finding("reviewer"),
		finding("reviewer", "main"),
		finding("reviewer", "main"),
	]);

	assert.match(
		section,
		/Counts against: <span class="mark violet">main<\/span> 2, <span class="muted">rejected<\/span> 1\. Found by: <span class="mark amber">reviewer<\/span> 3\./,
	);
});

test("with rejected findings only, the first half reads rejected and their count", () => {
	const tally = tallyOf([finding("reviewer"), finding("human")]);

	assert.equal(
		tally,
		"Counts against: rejected 2. Found by: human 1, reviewer 1.",
	);
});

test("the table's columns are #, What was wrong, Counts against, Found by and When", () => {
	const section = sectionOf([finding("reviewer", "main")]);

	assert.match(
		section,
		/<thead><tr><th class="number">#<\/th><th>What was wrong<\/th><th>Counts against<\/th><th>Found by<\/th><th>When<\/th><\/tr><\/thead>/,
	);
});
