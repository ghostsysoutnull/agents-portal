import assert from "node:assert/strict";
import { test } from "node:test";
import { Pages, type RestApi } from "../../src/pages/pages.ts";
import type {
	FaultKindAnswer,
	RetrospectivesAnswer,
} from "../../src/pages/retrospectives-answer.ts";
import {
	finishNewTasks,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";
import {
	captured,
	headsOf,
	makeKind,
	NO_RETROSPECTIVES,
	pageOfReading,
	partsOf,
	qualityPage,
	recordFault,
	recordRejectedFinding,
	rowsOf,
	sectionOf,
	sortFindings,
	startRetrospective,
	subHeadOf,
	textOf,
} from "./quality-portals.ts";

// The portal of each test has AP's tasks AP-1 and AP-2 and its sessions 1
// and 2, so that its first retrospective's work item is AP-3.

const HEADING = "Retrospectives";
const SUGGESTIONS_HEADING = "Suggestions";
const WORK_AFTER_HEADING = "Work after each retrospective";
const KINDS_HEADING = "Kinds of fault";
const PERIOD_LINE = "Over everything, whatever the period shown above.";

async function sectionAt(portal: Portal, query = ""): Promise<string> {
	return sectionOf(await qualityPage(portal, query), HEADING);
}

// The line of the due, which follows the muted line of the period and is not
// muted itself.
function dueLineOf(section: string): string {
	return textOf(
		captured(
			/<p class="muted">Over everything, whatever the period shown above\.<\/p>\n<p>(.*)<\/p>/,
			section,
		),
	);
}

// The table of retrospectives ends where the work after each begins, or the
// suggestions when there is no retrospective.
function retrospectiveRowsOf(section: string): string[][] {
	const { before } = partsOf(section, SUGGESTIONS_HEADING);
	return rowsOf(before.split(subHeadOf(WORK_AFTER_HEADING))[0] ?? "");
}

function kindRowsOf(section: string): string[][] {
	return rowsOf(partsOf(section, KINDS_HEADING).from);
}

// The line of the findings under no kind, which is not muted.
function unsortedLineOf(section: string): string {
	return captured(/<p>(Findings under no kind: [^<]*)<\/p>/, section);
}

async function finishItem(portal: Portal, item: string, session = 1) {
	await portal.post(`/projects/AP/items/${item}/finish`, { session });
}

// The session files a defect, claims it and finishes it with AP-1 as its
// cause.
async function finishDefectWithCause(portal: Portal): Promise<void> {
	const { body } = await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post(`/projects/AP/items/${body.item.id}/finish`, {
		session: 1,
		cause: "AP-1",
	});
}

// Session 1 lets go of the retrospective by claiming other work, and its
// work item AP-3 is archived.
async function archiveFirstRetrospective(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/archive", {});
}

function sectionOfReading(reading: Partial<RetrospectivesAnswer>): string {
	return sectionOf(
		pageOfReading({ ...NO_RETROSPECTIVES, ...reading }),
		HEADING,
	);
}

function kind(overrides: Partial<FaultKindAnswer>): FaultKindAnswer {
	return {
		number: 1,
		name: "a rule with a gap",
		belongs: "a rule that leaves a case unsaid",
		faultsCaught: 0,
		findingsRejected: 0,
		...overrides,
	};
}

// Where the section stands

for (const query of ["", "?days=7", "?days=30"]) {
	test(`the section stands after Faults by work item and before Defects, with its line of the period, for "${query}"`, async () => {
		const portal = await portalWithTwoSessions();

		const page = await qualityPage(portal, query);

		const headings = [...page.matchAll(/<h2>([^<]*)<\/h2>/g)].map(
			([, heading]) => heading,
		);
		const at = headings.indexOf(HEADING);
		assert.deepEqual(headings.slice(at - 1, at + 2), [
			"Faults by work item",
			HEADING,
			"Defects",
		]);
		assert.match(
			sectionOf(page, HEADING),
			new RegExp(
				`^<h2>${HEADING}</h2><div class="panel-body">\n<p class="muted">${PERIOD_LINE}</p>`,
			),
		);
	});
}

test("the reading is not cut by the period: a retrospective of 8 days ago is on the page of the last 7 days", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	portal.atTimeAfterNoon({ hours: 8 * 24 });

	const section = await sectionAt(portal, "?days=7");

	assert.equal(retrospectiveRowsOf(section)[0]?.[1], "AP-3");
});

// The line of the due

test("due with work items alone names how many were finished since the project began", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 10);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 10 work items were finished since the project began.",
	);
});

test("due with one defect alone says it got its cause", async () => {
	const portal = await portalWithTwoSessions();
	await finishDefectWithCause(portal);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 1 defect got its cause since the project began.",
	);
});

test("due with two defects alone says they got their cause", async () => {
	const portal = await portalWithTwoSessions();
	await finishDefectWithCause(portal);
	await finishDefectWithCause(portal);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 2 defects got their cause since the project began.",
	);
});

test("due with both signs names both", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 9);
	await finishDefectWithCause(portal);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 10 work items were finished and 1 defect got its cause since the project began.",
	);
});

test("due since a retrospective names its number", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await finishItem(portal, "AP-3");
	await finishNewTasks(portal, 10);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 10 work items were finished since retrospective 1.",
	);
});

test("the counts of the due have no thousands separated", () => {
	const section = sectionOfReading({ due: { finished: 1204, since: 1000 } });

	assert.equal(
		dueLineOf(section),
		"A retrospective is due: 1204 work items were finished since retrospective 1000.",
	);
});

test("one under way and held names the session that holds it", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal, 2);

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"Retrospective 1 is under way, held by session 2.",
	);
});

test("one under way whose session handed off is not held", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const section = await sectionAt(portal);

	assert.equal(
		dueLineOf(section),
		"Retrospective 1 is under way and not held.",
	);
});

test("with one closed and nothing since, no retrospective is due", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await finishItem(portal, "AP-3");

	const section = await sectionAt(portal);

	assert.equal(dueLineOf(section), "No retrospective is due.");
});

test("an older retrospective brought back while the newest is done reads started in its row, and is not under way", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await archiveFirstRetrospective(portal);
	await startRetrospective(portal);
	await finishItem(portal, "AP-4");
	await portal.post("/projects/AP/items/AP-3/restore", {});

	const section = await sectionAt(portal);

	assert.deepEqual(
		retrospectiveRowsOf(section).map((cells) => cells[4]),
		["started | not held", "done"],
	);
	assert.equal(dueLineOf(section), "No retrospective is due.");
});

// The table of retrospectives

test("with no retrospective the table is the muted line that says so", async () => {
	const portal = await portalWithTwoSessions();

	const { before } = partsOf(await sectionAt(portal), SUGGESTIONS_HEADING);

	assert.match(before, /<p class="muted">No retrospective yet\.<\/p>/);
	assert.doesNotMatch(before, /<table>/);
});

test("a retrospective's row has its number, its work item linked, who started it, when, and its status", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await startRetrospective(portal);

	const section = await sectionAt(portal);

	assert.deepEqual(retrospectiveRowsOf(section), [
		["1", "AP-3", "session 1", "12:05:00", "started | held by session 1", ""],
	]);
	assert.match(
		section,
		/<tr><td class="number" data-sort="1"><a href="\/projects\/AP\/retrospectives\/1">1<\/a><\/td><td data-sort="3"><a href="\/projects\/AP\/items\/AP-3">AP-3<\/a><\/td>/,
	);
	assert.match(
		section,
		/<span class="mark amber">started<\/span><div class="muted">held by <a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/div>/,
	);
});

test("the table of retrospectives has its heads, the number standing right", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);

	const { before } = partsOf(await sectionAt(portal), SUGGESTIONS_HEADING);

	assert.deepEqual(
		headsOf(before).map(({ text, standsRight }) => [text, standsRight]),
		[
			["Number", true],
			["Work item", false],
			["Started by", false],
			["Started", false],
			["Status", false],
			["Summary", false],
		],
	);
});

test("of two retrospectives, one done and one started by another session, each has its row in the order of their numbers", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await finishItem(portal, "AP-3");
	portal.atMinute(3);
	await startRetrospective(portal, 2);

	const section = await sectionAt(portal);

	assert.deepEqual(retrospectiveRowsOf(section), [
		["1", "AP-3", "session 1", "12:00:00", "done", ""],
		["2", "AP-4", "session 2", "12:03:00", "started | held by session 2", ""],
	]);
	assert.match(section, /<span class="mark green">done<\/span><\/td>/);
});

test("an archived retrospective has its mark and no line under it", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await archiveFirstRetrospective(portal);

	const section = await sectionAt(portal);

	assert.deepEqual(retrospectiveRowsOf(section), [
		["1", "AP-3", "session 1", "12:00:00", "archived", ""],
	]);
	assert.match(section, /<span class="mark grey">archived<\/span><\/td>/);
	assert.equal(dueLineOf(section), "No retrospective is due.");
});

test("a session that took a retrospective over is in its status, and the one that started it stays in Started by", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await startRetrospective(portal, 2);

	const section = await sectionAt(portal);

	assert.deepEqual(retrospectiveRowsOf(section), [
		["1", "AP-3", "session 1", "12:00:00", "started | held by session 2", ""],
	]);
});

test("a retrospective's number of a thousand or more has no thousands separated", () => {
	const section = sectionOfReading({
		retrospectives: [
			{
				number: 1204,
				item: "AP-1300",
				session: 1000,
				startedAt: "2026-12-04T12:00:00Z",
				status: "started",
				heldBy: 1001,
			},
		],
	});

	assert.deepEqual(retrospectiveRowsOf(section)[0], [
		"1204",
		"AP-1300",
		"session 1000",
		"12:00:00",
		"started | held by session 1001",
		"",
	]);
	assert.equal(
		dueLineOf(section),
		"Retrospective 1204 is under way, held by session 1001.",
	);
});

// The table of kinds

test("the kinds stand under their own heading, one level below the section's", async () => {
	const portal = await portalWithTwoSessions();

	const section = await sectionAt(portal);

	assert.match(section, /<div class="sub-head">Kinds of fault<\/div>/);
});

test("with no kind the table is the muted line that says so", async () => {
	const portal = await portalWithTwoSessions();

	const { from } = partsOf(await sectionAt(portal), KINDS_HEADING);

	assert.match(from, /<p class="muted">No kind of fault yet\.<\/p>/);
	assert.doesNotMatch(from, /<table>/);
});

test("one kind made and not used reads 0 and 0, and the row of sums says 1 kind", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await makeKind(portal, "a rule with a gap");

	const section = await sectionAt(portal);

	assert.deepEqual(kindRowsOf(section), [
		["a rule with a gap", "What belongs under a rule with a gap", "0", "0"],
		["All", "1 kind", "0", "0"],
	]);
});

test("three kinds stand by name, Reviewer before developer, with their counts and their sums", async () => {
	const portal = await portalWithTwoSessions();
	await recordFault(portal, "AP-1");
	await recordFault(portal, "AP-1");
	await recordRejectedFinding(portal, "AP-2");
	await startRetrospective(portal);
	await makeKind(portal, "developer slip");
	await makeKind(portal, "missing test");
	await makeKind(portal, "Reviewer blind spot");
	await sortFindings(portal, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 3 },
		{ item: "AP-2", number: 1, kind: 3 },
	]);

	const section = await sectionAt(portal);

	assert.deepEqual(kindRowsOf(section), [
		["Reviewer blind spot", "What belongs under Reviewer blind spot", "1", "1"],
		["developer slip", "What belongs under developer slip", "1", "0"],
		["missing test", "What belongs under missing test", "0", "0"],
		["All", "3 kinds", "2", "1"],
	]);
});

test("the table of kinds has its heads, the counts standing right", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await makeKind(portal, "a rule with a gap");

	const { from } = partsOf(await sectionAt(portal), KINDS_HEADING);

	assert.deepEqual(
		headsOf(from).map(({ text, standsRight }) => [text, standsRight]),
		[
			["Kind", false],
			["What belongs under it", false],
			["Faults caught", true],
			["Findings rejected", true],
		],
	);
});

test("the counts of a kind and their sums have their thousands separated", () => {
	const section = sectionOfReading({
		kinds: [
			kind({ faultsCaught: 1000, findingsRejected: 2 }),
			kind({ number: 2, name: "b", faultsCaught: 204, findingsRejected: 999 }),
		],
	});

	assert.deepEqual(kindRowsOf(section), [
		["a rule with a gap", "a rule that leaves a case unsaid", "1,000", "2"],
		["b", "a rule that leaves a case unsaid", "204", "999"],
		["All", "2 kinds", "1,204", "1,001"],
	]);
});

// The findings under no kind

test("with no finding under no kind the line says none", async () => {
	const portal = await portalWithTwoSessions();

	const section = await sectionAt(portal);

	assert.equal(unsortedLineOf(section), "Findings under no kind: none.");
});

test("the line counts faults and rejected findings under no kind alike, and not those sorted", async () => {
	const portal = await portalWithTwoSessions();
	await recordFault(portal, "AP-1");
	await recordFault(portal, "AP-1");
	await recordRejectedFinding(portal, "AP-2");
	await startRetrospective(portal);
	await makeKind(portal, "a rule with a gap");
	await sortFindings(portal, [{ item: "AP-1", number: 1, kind: 1 }]);

	const section = await sectionAt(portal);

	assert.equal(unsortedLineOf(section), "Findings under no kind: 2.");
});

test("above 200 findings under no kind the line counts those not listed too", async () => {
	const portal = await portalWithTwoSessions();
	for (let recorded = 0; recorded < 201; recorded++) {
		await recordFault(portal, "AP-1");
	}

	const section = await sectionAt(portal);

	assert.equal(unsortedLineOf(section), "Findings under no kind: 201.");
});

test("a count of findings under no kind above a thousand has its thousands separated", () => {
	const listed = Array.from({ length: 200 }, () => ({}));

	const section = sectionOfReading({
		unsorted: { findings: listed, rest: 1004 },
	});

	assert.equal(unsortedLineOf(section), "Findings under no kind: 1,204.");
});

// What is muted

test("the lines of the period, of no retrospective, of no suggestion and of no kind are muted; the due and the findings under no kind are not", async () => {
	const portal = await portalWithTwoSessions();

	const section = await sectionAt(portal);

	const muted = [...section.matchAll(/<p class="muted">([^<]*)<\/p>/g)].map(
		([, line]) => line,
	);
	const plain = [...section.matchAll(/<p>([^<]*)<\/p>/g)].map(
		([, line]) => line,
	);
	assert.deepEqual(muted, [
		PERIOD_LINE,
		"No retrospective yet.",
		"No suggestion yet.",
		"No kind of fault yet.",
	]);
	assert.deepEqual(plain, [
		"No retrospective is due.",
		"Findings under no kind: none.",
	]);
});

// What the page reads

// The REST API of the portal, with the paths the pages ask of it.
function countingApi(portal: Portal): {
	readonly api: RestApi;
	readonly paths: string[];
} {
	const paths: string[] = [];
	const real = portal.restApi();
	return {
		paths,
		api: {
			request: (path) => {
				paths.push(path);
				return real.request(path);
			},
		},
	};
}

test("the page reads the totals, the retrospectives and the work after each, with no session, for each period", async () => {
	const portal = await portalWithTwoSessions();
	const { api, paths } = countingApi(portal);
	const pages = new Pages(api, "UTC");

	await pages.serveQuality("AP");
	await pages.serveQuality("AP", "7");

	assert.deepEqual(paths, [
		"/projects/AP/totals",
		"/projects/AP/retrospectives",
		"/projects/AP/retrospectives/periods",
		"/projects",
		"/projects/AP/totals?days=7",
		"/projects/AP/retrospectives",
		"/projects/AP/retrospectives/periods",
		"/projects",
	]);
});

test("for a project that does not exist neither the retrospectives nor the work after each are read", async () => {
	const portal = await portalWithTwoSessions();
	const { api, paths } = countingApi(portal);

	const response = await new Pages(api, "UTC").serveQuality("QQ");

	assert.equal(response.status, 404);
	assert.deepEqual(paths, ["/projects/QQ/totals"]);
});

test("for a days that is refused nothing is read", async () => {
	const portal = await portalWithTwoSessions();
	const { api, paths } = countingApi(portal);

	const response = await new Pages(api, "UTC").serveQuality("AP", "14");

	assert.equal(response.status, 400);
	assert.deepEqual(paths, []);
});
