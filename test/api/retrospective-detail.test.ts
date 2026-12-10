import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

// The rules are in docs/design/retrospective.md, "The Retrospective page
// (AP-154)". Retrospective 1 has the work item AP-3 and retrospective 2 AP-4.

const RETROSPECTIVES = "/projects/AP/retrospectives";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

function fault(portal: Portal, text: string) {
	return portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		text,
		countsAgainst: "main",
	});
}

function makeKind(portal: Portal, session: number, name: string) {
	return portal.post(`${RETROSPECTIVES}/kinds`, {
		session,
		name,
		belongs: `${name} belongs here.`,
	});
}

function sort(portal: Portal, session: number, ...entries: number[][]) {
	const findings = entries.map(([number, kind]) => ({
		item: "AP-1",
		number,
		kind,
	}));
	return portal.post(`${RETROSPECTIVES}/sort`, { session, findings });
}

function finishRetrospective(portal: Portal, item: string, session: number) {
	return portal.post(`/projects/AP/items/${item}/finish`, { session });
}

// AP-1 is finished by session 1 with three faults. Retrospective 1, session
// 1, makes the kinds "Zeta" (1) and "Alpha" (2), sorts finding 1 and 2 into
// Zeta and finding 3 into Alpha, and is done.
async function portalWithFirstDone(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await fault(portal, "One.");
	await fault(portal, "Two.");
	await fault(portal, "Three.");
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Zeta");
	await makeKind(portal, 1, "Alpha");
	await sort(portal, 1, [1, 1], [2, 1], [3, 2]);
	await finishRetrospective(portal, "AP-3", 1);
	return portal;
}

// As portalWithFirstDone, and session 2 holds retrospective 2, which made the
// kind "Beta" (3) and moved finding 1 into it.
async function portalWithSecondUnderWay(): Promise<Portal> {
	const portal = await portalWithFirstDone();
	await portal.post(RETROSPECTIVES, { session: 2 });
	await makeKind(portal, 2, "Beta");
	await sort(portal, 2, [1, 3]);
	return portal;
}

// Retrospective 1 under way, held by session 1.
async function portalWithFirstUnderWay(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	return portal;
}

async function detailOf(portal: Portal, number: number | string) {
	return (await portal.get(`${RETROSPECTIVES}/${number}`)).body;
}

// The address

test("an unknown number is refused with 404 and a line that names it", async () => {
	const portal = await portalWithFirstDone();

	for (const number of ["2", "0", "abc", "1.5", "01"]) {
		const answer = await portal.get(`${RETROSPECTIVES}/${number}`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, new RegExp(`retrospective ${number} `));
	}
});

test("an unknown project is refused as on every address of a project", async () => {
	const portal = await portalWithFirstDone();

	const answer = await portal.get("/projects/ZZ/retrospectives/1");

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /ZZ/);
});

test("a number of another project's retrospective is not found", async () => {
	const portal = await portalWithFirstDone();

	const answer = await portal.get("/projects/XY/retrospectives/1");

	assert.equal(answer.status, 404);
});

test("since-last keeps its own address", async () => {
	const portal = await portalWithFirstDone();

	const { body } = await portal.get(`${RETROSPECTIVES}/since-last`);

	assert.equal(body.retrospective, 1);
	assert.deepEqual(Object.keys(body), [
		"retrospective",
		"defects",
		"workItems",
	]);
});

test("the answer has the retrospective as the reading has it", async () => {
	const portal = await portalWithFirstDone();

	const { retrospective } = await detailOf(portal, 1);

	assert.deepEqual(retrospective, {
		number: 1,
		item: "AP-3",
		session: 1,
		startedAt: "2026-12-04T12:00:00Z",
		status: "done",
	});
});

// What it read

test("retrospective 1 read the project from its start, and has no from", async () => {
	const portal = await portalWithFirstDone();

	const { read } = await detailOf(portal, 1);

	assert.equal("from" in read, false);
	assert.deepEqual(
		read.workItems.map((workItem: { item: string }) => workItem.item),
		["AP-1"],
	);
	assert.equal(read.workItems[0].faultsCaught, 3);
});

test("retrospective 2 read from the start of retrospective 1, without a work item of a retrospective", async () => {
	const portal = await portalWithFirstDone();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/finish", { session: 2 });
	await portal.post(RETROSPECTIVES, { session: 2 });

	const second = (await detailOf(portal, 2)).read;
	const first = (await detailOf(portal, 1)).read;

	assert.equal(second.from, 1);
	assert.deepEqual(
		second.workItems.map((workItem: { item: string }) => workItem.item),
		["AP-2"],
	);
	assert.deepEqual(
		first.workItems.map((workItem: { item: string }) => workItem.item),
		["AP-1"],
	);
});

test("a defect that got its cause is in the period it got it in, with its cause", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/edit", { kind: "defect" });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/finish", {
		session: 2,
		cause: "AP-1",
	});
	await portal.post(RETROSPECTIVES, { session: 1 });

	const { read } = await detailOf(portal, 1);

	assert.deepEqual(read.defects, [
		{
			item: "AP-2",
			title: "The second task",
			cause: "AP-1",
			causeTitle: "The first task",
		},
	]);
});

test("a retrospective with nothing in its period has empty lists", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });

	const { read } = await detailOf(portal, 1);

	assert.deepEqual(read, { defects: [], workItems: [] });
});

// Kinds of fault

test("the kinds are by name, each with the findings its last sorting put under it", async () => {
	const portal = await portalWithFirstDone();

	const { kinds } = await detailOf(portal, 1);

	assert.deepEqual(
		kinds.map((kind: { name: string }) => kind.name),
		["Alpha", "Zeta"],
	);
	const [alpha, zeta] = kinds;
	assert.equal(alpha.number, 2);
	assert.equal(alpha.belongs, "Alpha belongs here.");
	assert.equal(alpha.made, true);
	assert.deepEqual(
		zeta.findings.map((found: { number: number }) => found.number),
		[1, 2],
	);
	assert.equal(zeta.findings[0].item, "AP-1");
	assert.equal(zeta.findings[0].itemTitle, "The first task");
	assert.equal(zeta.findings[0].text, "One.");
	assert.equal("movedTo" in zeta.findings[0], false);
});

test("a finding moved later stays under the kind this retrospective gave it, with where it is now", async () => {
	const portal = await portalWithSecondUnderWay();

	const first = await detailOf(portal, 1);
	const second = await detailOf(portal, 2);

	const zeta = first.kinds.find(
		(kind: { name: string }) => kind.name === "Zeta",
	);
	assert.deepEqual(zeta.findings[0].movedTo, {
		kind: 3,
		name: "Beta",
		retrospective: 2,
	});
	assert.equal("movedTo" in zeta.findings[1], false);
	assert.deepEqual(
		second.kinds.map((kind: { name: string }) => kind.name),
		["Beta"],
	);
	assert.equal(second.kinds[0].made, true);
	assert.deepEqual(
		second.kinds[0].findings.map((found: { number: number }) => found.number),
		[1],
	);
});

test("a kind a retrospective made and sorted nothing into is listed with no findings", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Empty");

	const { kinds } = await detailOf(portal, 1);

	assert.equal(kinds.length, 1);
	assert.deepEqual(kinds[0].findings, []);
	assert.equal(kinds[0].made, true);
});

test("a finding withdrawn since is left out, and a kind left with none is not listed", async () => {
	const portal = await portalWithFirstDone();
	await portal.post("/projects/AP/items/AP-1/findings/3/withdraw", {});

	const { kinds } = await detailOf(portal, 1);

	const alpha = kinds.find((kind: { name: string }) => kind.name === "Alpha");
	assert.deepEqual(alpha.findings, []);
	assert.equal(alpha.made, true);
});

test("a kind made by an earlier retrospective and not sorted into by this one is not listed", async () => {
	const portal = await portalWithSecondUnderWay();

	const { kinds } = await detailOf(portal, 2);

	assert.equal(kinds.length, 1);
});

test("a retrospective that sorted nothing has no kinds", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });

	const { kinds } = await detailOf(portal, 1);

	assert.deepEqual(kinds, []);
});

// Suggestions and judgements

test("a suggestion made by the retrospective has the figures, and which retrospective set its state", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Gap");
	await portal.post(`${RETROSPECTIVES}/suggestions`, {
		session: 1,
		text: "Say the case.",
		kind: 1,
	});
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 1,
		state: "in-effect",
		commit: COMMIT,
	});
	await finishRetrospective(portal, "AP-3", 1);
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "helped",
		why: "Fewer gaps.",
	});

	const first = await detailOf(portal, 1);
	const second = await detailOf(portal, 2);

	assert.equal(first.suggestions.length, 1);
	assert.equal(first.suggestions[0].state, "helped");
	assert.equal(first.suggestions[0].stateSetBy, 2);
	assert.equal(first.suggestions[0].kindName, "Gap");
	assert.ok(first.suggestions[0].figure);
	assert.deepEqual(second.suggestions, []);
	assert.deepEqual(second.judged, [
		{
			suggestion: 1,
			text: "Say the case.",
			kindName: "Gap",
			retrospective: 1,
			state: "helped",
			why: "Fewer gaps.",
			figure: {
				before: { workItems: 0, findings: 0 },
				after: { workItems: 0, findings: 0, unsorted: 0 },
			},
		},
	]);
	assert.deepEqual(first.judged, []);
});

test("a suggestion made and not moved has no stateSetBy", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Gap");
	await portal.post(`${RETROSPECTIVES}/suggestions`, {
		session: 1,
		text: "Say the case.",
		kind: 1,
	});

	const { suggestions } = await detailOf(portal, 1);

	assert.equal("stateSetBy" in suggestions[0], false);
});

test("a suggestion of another retrospective put into effect, or withdrawn from made, is not judged", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Gap");
	for (const text of ["First.", "Second."]) {
		await portal.post(`${RETROSPECTIVES}/suggestions`, {
			session: 1,
			text,
			kind: 1,
		});
	}
	await finishRetrospective(portal, "AP-3", 1);
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "in-effect",
		commit: COMMIT,
	});
	await portal.post(`${RETROSPECTIVES}/suggestions/2/state`, {
		session: 2,
		state: "withdrawn",
		why: "Not needed.",
	});

	const { judged, history } = await detailOf(portal, 2);

	assert.deepEqual(judged, []);
	assert.equal(
		history.filter(
			(entry: { what?: string }) => entry.what === "suggestion-state-set",
		).length,
		2,
	);
});

test("a suggestion withdrawn from in effect is judged", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Gap");
	await portal.post(`${RETROSPECTIVES}/suggestions`, {
		session: 1,
		text: "Say the case.",
		kind: 1,
	});
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 1,
		state: "in-effect",
		commit: COMMIT,
	});
	await finishRetrospective(portal, "AP-3", 1);
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "withdrawn",
		why: "It hurt.",
	});

	const { judged } = await detailOf(portal, 2);

	assert.equal(judged.length, 1);
	assert.equal(judged[0].state, "withdrawn");
});

test("a retrospective that judged nothing has no judged", async () => {
	const portal = await portalWithSecondUnderWay();

	const { judged } = await detailOf(portal, 2);

	assert.deepEqual(judged, []);
});

// History

test("the history titles the slice and the epic its work item is placed in", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/slices", {
		title: "You see it",
		description: "",
	});
	await portal.post("/projects/AP/epics", {
		title: "Quality",
		description: "",
	});
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post("/projects/AP/items/AP-3/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-3/place", { epic: 1 });

	const { history } = await detailOf(portal, 1);

	const titles = history
		.filter(({ kind }: { kind?: string }) => kind?.startsWith("item-placed"))
		.map(({ details }: { details: Record<string, string> }) => [
			details.sliceTitle,
			details.epicTitle,
		]);
	assert.deepEqual(titles, [
		["You see it", undefined],
		[undefined, "Quality"],
	]);
});

test("the history is oldest first: the work item's events, and the kinds made, findings sorted and suggestions made", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await makeKind(portal, 1, "Gap");
	await portal.post(`${RETROSPECTIVES}/suggestions`, {
		session: 1,
		text: "Say the case.",
		kind: 1,
	});
	await finishRetrospective(portal, "AP-3", 1);

	const { history } = await detailOf(portal, 1);

	const names = history.map(
		(entry: { kind?: string; what?: string }) => entry.what ?? entry.kind,
	);
	assert.deepEqual(names, [
		"item-created",
		"item-claimed",
		"kind-created",
		"suggestion-made",
		"item-finished",
	]);
	const kindMade = history[2];
	assert.equal(kindMade.name, "Gap");
	assert.equal(kindMade.session, 1);
	assert.equal(kindMade.at, "2026-12-04T12:00:00Z");
});

test("a sorting is one entry with its counts", async () => {
	const portal = await portalWithFirstDone();

	const { history } = await detailOf(portal, 1);

	const sorting = history.find(
		(entry: { what?: string }) => entry.what === "findings-sorted",
	);
	assert.equal(sorting.findingCount, 3);
	assert.equal(sorting.kindCount, 2);
});

test("the events of another retrospective's span are not in the history", async () => {
	const portal = await portalWithSecondUnderWay();

	const { history } = await detailOf(portal, 1);

	const kindsMade = history.filter(
		(entry: { what?: string }) => entry.what === "kind-created",
	);
	assert.deepEqual(
		kindsMade.map((entry: { name: string }) => entry.name),
		["Zeta", "Alpha"],
	);
});

test("the Activity feed never gives a kind made", async () => {
	const portal = await portalWithFirstDone();

	const { body } = await portal.get("/projects/AP/activity");

	const whats = body.feed.map((entry: { what: string }) => entry.what);
	assert.equal(whats.includes("kind-created"), false);
});

// The link from the Item page

test("a retrospective's work item answers with its number, and no other work item does", async () => {
	const portal = await portalWithFirstDone();

	const own = await portal.get("/projects/AP/items/AP-3");
	const other = await portal.get("/projects/AP/items/AP-1");

	assert.equal(own.body.retrospective, 1);
	assert.equal("retrospective" in other.body, false);
});

test("a bad number in a project that does not exist is refused as an unknown project", async () => {
	const portal = await portalWithFirstDone();

	const answer = await portal.get("/projects/NOPE/retrospectives/abc");

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /NOPE/);
	assert.doesNotMatch(answer.body.refusal, /retrospective abc/);
});

test("underWay is true only for the newest while its work item is started", async () => {
	const portal = await portalWithFirstDone();
	await portal.post(RETROSPECTIVES, { session: 2 });

	const first = (await detailOf(portal, 1)).retrospective;
	const second = (await detailOf(portal, 2)).retrospective;

	assert.equal("underWay" in first, false);
	assert.equal(second.underWay, true);
});

test("an older retrospective brought back is not under way", async () => {
	const portal = await portalWithFirstUnderWay();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/archive", {});
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post("/projects/AP/items/AP-3/restore", {});

	const first = (await detailOf(portal, 1)).retrospective;

	assert.equal(first.status, "started");
	assert.equal("underWay" in first, false);
});
