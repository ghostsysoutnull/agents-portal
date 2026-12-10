import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";

// The rules are in docs/design/retrospective.md, "The Retrospective page
// (AP-154)". Retrospective 1 has the work item AP-3 and retrospective 2 AP-4.

const RETROSPECTIVES = "/projects/AP/retrospectives";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

async function pageOf(portal: Portal, number: number | string = 1) {
	return portal.getPage(`${RETROSPECTIVES}/${number}`);
}

// The part of the page from one heading of a section to the next.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

function textOf(markup: string): string {
	return markup
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

// AP-1 finished by session 1 with a fault, then retrospective 1 by session 1,
// which made the kind "Gap" and sorted the fault into it.
async function portalWithFirstUnderWay(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		text: "The refusal's status is not named.",
		countsAgainst: "main",
	});
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Gap",
		belongs: "A rule that leaves a case unsaid.",
	});
	await portal.post(`${RETROSPECTIVES}/sort`, {
		session: 1,
		findings: [{ item: "AP-1", number: 1, kind: 1 }],
	});
	return portal;
}

test("the History writes the title of the slice and of the epic its work item is placed in under the pointer", async () => {
	const portal = await portalWithFirstUnderWay();
	await portal.post("/projects/AP/slices", {
		title: "You see it",
		description: "",
	});
	await portal.post("/projects/AP/epics", {
		title: "Quality",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-3/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-3/place", { epic: 1 });

	const { text } = await pageOf(portal);

	const history = sectionOf(text, "History");
	assert.deepEqual(
		[
			history.includes(
				'<a href="/projects/AP/slices/1" title="You see it">slice 1</a>',
			),
			history.includes(
				'<a href="/projects/AP/epics/1" title="Quality">epic 1</a>',
			),
		],
		[true, true],
	);
});

async function portalWithFirstDone(): Promise<Portal> {
	const portal = await portalWithFirstUnderWay();
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		closingNote: "Sorted one finding.\n\nDone:\n- Kind 1.",
	});
	return portal;
}

test("the Retrospective page is an HTML page headed with its number", async () => {
	const portal = await portalWithFirstUnderWay();

	const page = await pageOf(portal);

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
	assert.match(page.text, /<h2 class="subject-title">Retrospective 1<\/h2>/);
	assert.match(page.text, /As of/);
});

test("the page is behind the same door as the REST API", async () => {
	const portal = await portalWithFirstUnderWay();

	const page = await portal.getPage(
		`${RETROSPECTIVES}/1`,
		"http://evil.example:4270",
	);

	assert.equal(page.status, 403);
});

test("a number the project does not have, or that is no whole number, gets a page that says so", async () => {
	const portal = await portalWithFirstUnderWay();

	for (const number of ["2", "0", "abc", "1.5"]) {
		const page = await pageOf(portal, number);

		assert.equal(page.status, 404);
		assert.match(page.text, /No such retrospective/);
		assert.match(page.text, new RegExp(`no retrospective ${number}\\.`));
	}
});

test("a project that does not exist gets the page of an unknown project", async () => {
	const portal = await portalWithFirstUnderWay();

	const page = await portal.getPage("/projects/ZZ/retrospectives/1");

	assert.equal(page.status, 404);
	assert.match(page.text, /No such project/);
});

test("the head has its work item linked, the session, the start and the status", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	assert.match(
		text,
		/Work item <a href="\/projects\/AP\/items\/AP-3">AP-3<\/a>, started by <a href="\/projects\/AP\/sessions\/1">session 1<\/a> at <span class="time">12:00:00<\/span>\./,
	);
	assert.match(text, /started<\/span>/);
});

// What it read

test("what it read says the period from the project's start, with the work items finished", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	const read = textOf(sectionOf(text, "What it read"));
	assert.match(
		read,
		/From the project's start to the start of this retrospective\./,
	);
	assert.match(read, /No defect got its cause in this period\./);
	assert.match(read, /AP-1 The first task/);
	assert.match(read, /no data no data 1 0/);
});

test("what it read says from which retrospective it started, with the number linked", async () => {
	const portal = await portalWithFirstDone();
	await portal.post(RETROSPECTIVES, { session: 2 });

	const { text } = await pageOf(portal, 2);

	const read = sectionOf(text, "What it read");
	assert.match(
		read,
		/From the start of retrospective <a href="\/projects\/AP\/retrospectives\/1">1<\/a> to the start of this one\./,
	);
	assert.match(read, /No work item was finished in this period\./);
});

test("a defect that got its cause is listed with both work items linked", async () => {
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

	const { text } = await pageOf(portal);

	const read = sectionOf(text, "What it read");
	assert.match(
		read,
		/<a href="\/projects\/AP\/items\/AP-2">AP-2<\/a> The second task, caused by <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> The first task/,
	);
});

// Kinds of fault

test("a kind opens to its findings, each with its work item, number, text and whom it counts against", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	const kinds = sectionOf(text, "Kinds of fault");
	assert.match(
		textOf(kinds),
		/Gap A rule that leaves a case unsaid\. 1 finding, made here/,
	);
	assert.match(kinds, /<details><summary>/);
	assert.match(kinds, /<a href="\/projects\/AP\/items\/AP-1">AP-1<\/a>/);
	assert.match(
		kinds,
		/The refusal&#39;s status is not named\.|The refusal's status is not named\./,
	);
	assert.match(kinds, /main/);
});

test("a finding moved later says where, with the retrospective linked", async () => {
	const portal = await portalWithFirstDone();
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 2,
		name: "Other",
		belongs: "Another kind.",
	});
	await portal.post(`${RETROSPECTIVES}/sort`, {
		session: 2,
		findings: [{ item: "AP-1", number: 1, kind: 2 }],
	});

	const { text } = await pageOf(portal, 1);

	assert.match(
		sectionOf(text, "Kinds of fault"),
		/Moved to Other by retrospective <a href="\/projects\/AP\/retrospectives\/2">2<\/a>\./,
	);
});

test("a kind made and sorted nothing into does not open", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Empty",
		belongs: "Nothing yet.",
	});

	const kinds = sectionOf((await pageOf(portal)).text, "Kinds of fault");

	assert.doesNotMatch(kinds, /<details>/);
	assert.match(textOf(kinds), /Empty Nothing yet\. 0 findings, made here/);
});

test("a retrospective that sorted nothing says so", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });

	const kinds = sectionOf((await pageOf(portal)).text, "Kinds of fault");

	assert.match(kinds, /It sorted no finding\./);
});

// Suggestions and judged

test("a suggestion it made shows with the retrospective that set its state, linked", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Gap",
		belongs: "A gap.",
	});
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
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "helped",
		why: "Fewer gaps.",
	});

	const first = await pageOf(portal, 1);
	const second = await pageOf(portal, 2);

	assert.match(
		sectionOf(first.text, "Suggestions"),
		/set by retrospective <a href="\/projects\/AP\/retrospectives\/2">2<\/a>/,
	);
	const judged = sectionOf(second.text, "Judged");
	assert.match(
		textOf(judged),
		/Suggestion 1, made by retrospective 1 : Say the case\. \(Gap\) \. Judged helped\. Why: Fewer gaps\./,
	);
	assert.match(judged, /<a href="\/projects\/AP\/retrospectives\/1">1<\/a>/);
	assert.match(
		sectionOf(second.text, "Suggestions"),
		/It made no suggestion\./,
	);
});

test("a retrospective that judged nothing says so", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	assert.match(
		sectionOf(text, "Judged"),
		/It judged no suggestion of an earlier retrospective\./,
	);
	assert.match(sectionOf(text, "Suggestions"), /It made no suggestion\./);
});

// The closing note and the history

test("the closing note is shown in parts, as the Item page shows one", async () => {
	const portal = await portalWithFirstDone();

	const { text } = await pageOf(portal);

	const note = sectionOf(text, "Closing note");
	assert.match(note, /Sorted one finding\./);
	assert.match(note, /Done/);
});

test("the newest under way has no closing note yet", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	assert.match(
		sectionOf(text, "Closing note"),
		/Under way: no closing note yet\./,
	);
});

test("an older retrospective brought back, with a newer one started, has no closing note and is not under way", async () => {
	const portal = await portalWithFirstDone();
	await portal.post(RETROSPECTIVES, { session: 2 });

	const first = await pageOf(portal, 1);
	const second = await pageOf(portal, 2);

	assert.match(sectionOf(first.text, "Closing note"), /Sorted one finding\./);
	assert.match(
		sectionOf(second.text, "Closing note"),
		/Under way: no closing note yet\./,
	);
});

test("a done retrospective with no closing note says so", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const { text } = await pageOf(portal);

	assert.match(sectionOf(text, "Closing note"), /No closing note\./);
});

test("the history reads as the feed does, with the kind made in its own words", async () => {
	const portal = await portalWithFirstDone();

	const { text } = await pageOf(portal);

	const history = textOf(sectionOf(text, "History"));
	assert.match(
		history,
		/made the kind of fault &quot;Gap&quot;|made the kind of fault "Gap"/,
	);
	assert.match(history, /sorted 1 finding into 1 kind of fault/);
	assert.match(history, /finished/);
	assert.ok(
		history.indexOf("claimed") < history.indexOf("made the kind"),
		"oldest first",
	);
});

// The links to it

test("the number of a retrospective in the Quality page's table links to its page", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await portal.getPage("/projects/AP/totals");

	assert.match(
		text,
		/<td class="number"[^>]*><a href="\/projects\/AP\/retrospectives\/1">1<\/a><\/td>/,
	);
	assert.match(text, /<a href="\/projects\/AP\/items\/AP-3">AP-3<\/a>/);
});

test("a retrospective's work item has a line that links to its page, and no other work item has", async () => {
	const portal = await portalWithFirstUnderWay();

	const own = await portal.getPage("/projects/AP/items/AP-3");
	const other = await portal.getPage("/projects/AP/items/AP-1");

	assert.match(
		own.text,
		/<p><a href="\/projects\/AP\/retrospectives\/1">Retrospective 1 of this project\.<\/a><\/p>/,
	);
	assert.doesNotMatch(other.text, /of this project\./);
});

// The faults the reviewer found

test("a page number that is no whole number asks the API for no retrospective, and since-last gets the page that says so", async () => {
	const portal = await portalWithFirstUnderWay();

	const page = await pageOf(portal, "since-last");

	assert.equal(page.status, 404);
	assert.match(page.text, /no retrospective since-last\./);
});

test("a bad number in a project that does not exist gets the unknown-project page", async () => {
	const portal = await portalWithFirstUnderWay();

	const page = await portal.getPage("/projects/NOPE/retrospectives/abc");
	const address = await portal.get("/projects/NOPE/retrospectives/abc");

	assert.equal(page.status, 404);
	assert.match(page.text, /No such project/);
	assert.match(address.body.refusal, /NOPE/);
	assert.doesNotMatch(address.body.refusal, /retrospective abc/);
});

test("a state the retrospective set itself has no line of who set it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Gap",
		belongs: "A gap.",
	});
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

	const { text } = await pageOf(portal, 1);

	assert.doesNotMatch(sectionOf(text, "Suggestions"), /set by/);
});

test("the head writes the status as the Quality page does, with who holds it", async () => {
	const portal = await portalWithFirstUnderWay();

	const { text } = await pageOf(portal);

	assert.match(
		text,
		/<div class="subject-state"><span class="mark amber">started<\/span><div class="muted">held by <a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/div><\/div>/,
	);
});

test("the head says a retrospective under way is not held, once its session lets go", async () => {
	const portal = await portalWithFirstUnderWay();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const { text } = await pageOf(portal);

	assert.match(text, /<div class="muted">not held<\/div>/);
});

test("a line of Judged names the retrospective that made it, linked, the state and why", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Gap",
		belongs: "A gap.",
	});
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
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "withdrawn",
		why: "It hurt.",
	});

	const { text } = await pageOf(portal, 2);

	const judged = sectionOf(text, "Judged");
	assert.match(
		judged,
		/<li>Suggestion 1, made by retrospective <a href="\/projects\/AP\/retrospectives\/1">1<\/a>: Say the case\. <span class="muted">\(Gap\)<\/span>\. Judged withdrawn\.<div class="muted">Why: It hurt\.<\/div><div class="muted">When judged: no work item before, none after\.<\/div><\/li>/,
	);
});

test("the Suggestions of a retrospective show a helped suggestion with both figures and a withdrawn one with its figure as judged", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "Gap",
		belongs: "A gap.",
	});
	for (const text of ["Say the case.", "Name the status."]) {
		await portal.post(`${RETROSPECTIVES}/suggestions`, {
			session: 1,
			text,
			kind: 1,
		});
		const number = text === "Say the case." ? 1 : 2;
		await portal.post(`${RETROSPECTIVES}/suggestions/${number}/state`, {
			session: 1,
			state: "in-effect",
			commit: COMMIT,
		});
	}
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 2 });
	await portal.post(`${RETROSPECTIVES}/suggestions/1/state`, {
		session: 2,
		state: "helped",
		why: "Fewer gaps.",
	});
	await portal.post(`${RETROSPECTIVES}/suggestions/2/state`, {
		session: 2,
		state: "withdrawn",
		why: "It hurt.",
	});

	const { text } = await pageOf(portal, 1);

	const rows = [
		...sectionOf(text, "Suggestions").matchAll(/<tr>(.*?)<\/tr>/gs),
	];
	const figureCells = rows
		.slice(1)
		.map(([, row]) =>
			[...(row ?? "").matchAll(/<td[^>]*>(.*?)<\/td>/gs)]
				.slice(6)
				.map(([, cell]) =>
					(cell ?? "")
						.replace(/<div class="muted">/g, " | ")
						.replace(/<\/div>/g, ""),
				),
		);
	assert.deepEqual(figureCells, [
		["no work item", "none | when judged | now none yet"],
		["no work item", "none | when judged"],
	]);
});
