import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import {
	commitId,
	main,
	sendState,
	stateCommit,
} from "../api/repository-states.ts";
import { batchOf } from "../telemetry/batches.ts";
import {
	mainRequest,
	portalWithSessionHoldingAP1,
	sectionOf,
} from "./quality-portals.ts";

// The rules are in docs/design/session-names.md, "The pages write a session
// with its name (AP-181)". The name holds "&", "<" and "'", which a page
// escapes as any text of the record.

const NAME = "R&D <b>'s page";
const WRITTEN_NAME = "&quot;R&amp;D &lt;b&gt;&#39;s page&quot;";
const OLDER_NAME = "the design";

// A session's link as a page writes it, with the words for its number and
// the name it has, if any, after them inside the link.
function linkOf(session: number, numberWords: string, name?: string): string {
	const named =
		name === undefined ? "" : ` <span class="s-name">${name}</span>`;
	return `<a href="/projects/AP/sessions/${session}">${numberWords}${named}</a>`;
}

const SESSION_2 = linkOf(2, "session 2", WRITTEN_NAME);

function claim(portal: Portal, item: string, body: object) {
	return portal.post(`/projects/AP/items/${item}/claim`, body);
}

// Session 2 claims AP-1 as "the design" at noon, adds a note, and is named
// NAME at minute 1, when it commits a change to AP-1. Session 1 has no name.
async function portalWithSessionNamedAgain(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 2, sessionName: OLDER_NAME });
	await portal.post("/projects/AP/items/AP-1/note", {
		session: 2,
		text: "A note.",
	});
	portal.atMinute(1);
	await claim(portal, "AP-1", { session: 2, sessionName: NAME });
	await sendState(
		portal,
		[
			stateCommit(commitId("c1"), [], {
				message: "AP-1: a change",
				at: "2026-12-04T12:01:00Z",
			}),
		],
		[main(commitId("c1"))],
	);
	return portal;
}

async function pageOf(portal: Portal, path: string): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP${path}`);
	return text;
}

// The Activity page

test("the head of a timeline's lane writes its session with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(
		page.includes(`<strong>${linkOf(2, "Session 2", WRITTEN_NAME)}</strong>`),
	);
});

test("the column Held by of Work writes the holder with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(page.includes(`<td class="who">${SESSION_2}<div class="said`));
});

test("the last thing that happened to a work item under way writes who did it with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(
		page.includes(
			`<span class="muted">·</span> ${SESSION_2} <span class="mark`,
		),
	);
});

test("the head of a live session's card writes the session with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(
		page.includes(
			`<span class="name">${linkOf(2, "Session 2", WRITTEN_NAME)}</span>`,
		),
	);
});

test("every line of the feed writes a session with the name it has now, older lines too", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	const feed = sectionOf(page, "Feed");
	assert.equal(
		feed.split(`<td class="who">${SESSION_2}</td>`).length - 1,
		4,
		"the lead, the claim, the note and the commit of session 2",
	);
	assert.ok(!page.includes(OLDER_NAME));
});

test("a session with no name is written as before", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(
		sectionOf(page, "Feed").includes(
			`<td class="who">${linkOf(1, "session 1")}</td>`,
		),
	);
});

test("a commit's line of the feed writes its session with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/activity");

	assert.ok(
		sectionOf(page, "Feed").includes(
			`<td class="who">${SESSION_2}</td><td><span class="mark violet">commit</span>`,
		),
	);
});

// Session 2, named NAME, asked question 1, which was answered on the page.
async function portalWithQuestionAnsweredOnPage(): Promise<Portal> {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/questions", {
		session: 2,
		text: "Which?\nA. One\nB. Two",
		options: ["A", "B"],
	});
	await portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "A",
	});
	return portal;
}

test("a question's lines of the feed write the session that asked with its name", async () => {
	const page = await pageOf(
		await portalWithQuestionAnsweredOnPage(),
		"/activity",
	);

	const feed = sectionOf(page, "Feed");
	assert.ok(feed.includes(`<td class="who">${SESSION_2}</td>`));
	assert.ok(
		feed.includes(
			`question 1 of ${SESSION_2} was answered on the page: A</td>`,
		),
	);
});

// The data of the dialog, as its script reads it.
function dialogDataOf(page: string): Record<string, unknown>[] {
	const json =
		/<script type="application\/json" id="waiting-questions">([\s\S]*?)<\/script>/.exec(
			page,
		)?.[1] ?? "[]";
	return JSON.parse(json);
}

test("the dialog's data has the asking session's name, in what it says of the question too, with each < written \\u003c", async () => {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/questions", {
		session: 2,
		text: "Which?",
		options: [],
	});

	const page = await pageOf(portal, "/activity");

	const [question] = dialogDataOf(page);
	assert.equal(question?.sessionName, NAME);
	assert.equal(
		question?.about,
		`session 2 "${NAME}", on AP-1 (The first task) · waits for 0 s`,
	);
	assert.ok(page.includes('"sessionName":"R&D \\u003cb>\'s page"'));
});

test("the dialog's data of a session with no name has none", async () => {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/questions", {
		session: 1,
		text: "Which?",
		options: [],
	});

	const [question] = dialogDataOf(await pageOf(portal, "/activity"));

	assert.equal("sessionName" in (question ?? {}), false);
	assert.equal(question?.about, "session 1 · waits for 0 s");
});

// Session 3, named "feed groups", held AP-2 and fell silent at noon; at
// minute 40 it is found dead. Session 4 handed off as "design docs".
async function portalWithDeadAndHandedOff(): Promise<Portal> {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await claim(portal, "AP-2", { session: 3, sessionName: "feed groups" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items", {
		...task("Design docs"),
		session: 4,
		claim: true,
		sessionName: "design docs",
	});
	await portal.post("/projects/AP/sessions/4/handoff", handoffSections());
	portal.atMinute(40);
	await claim(portal, "AP-1", { session: 2 });
	return portal;
}

const DEAD_SESSION_3 = `<td>${linkOf(3, "3", "&quot;feed groups&quot;")}</td>`;

test("the table of the dead sessions of the Activity page writes each with its name", async () => {
	const page = await pageOf(await portalWithDeadAndHandedOff(), "/activity");

	assert.ok(page.includes(DEAD_SESSION_3));
	assert.ok(page.includes(`<td>${linkOf(1, "1")}</td>`));
});

// The Project page

test("the tables of Now write each live and each dead session with its name, and the live one may break", async () => {
	const page = await pageOf(await portalWithDeadAndHandedOff(), "");

	const now = sectionOf(page, "Now");
	assert.match(
		now,
		new RegExp(
			`<table class="live">[\\s\\S]*<td>${escapedForRegExp(linkOf(2, "2", WRITTEN_NAME))}</td>`,
		),
	);
	assert.ok(now.includes(DEAD_SESSION_3));
	assert.ok(page.includes("table.live .s-name { white-space:normal; }"));
	assert.ok(page.includes(".s-name { color:#ffc857; white-space:nowrap; }"));
});

function escapedForRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("the card of the last handoff writes its session with its name", async () => {
	const page = await pageOf(await portalWithDeadAndHandedOff(), "");

	assert.ok(
		page.includes(
			`<span class="name">${linkOf(4, "Session 4", "&quot;design docs&quot;")}</span><span class="muted">handed off at</span>`,
		),
	);
});

test("the column Held by of Started writes the holder with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "");

	assert.ok(sectionOf(page, "Started").includes(`<td>${SESSION_2}</td>`));
});

test("the column Session of Recent sessions writes each with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "");

	const recent = sectionOf(page, "Recent sessions");
	assert.ok(recent.includes(`<td>${linkOf(2, "2", WRITTEN_NAME)}</td>`));
	assert.ok(recent.includes(`<td>${linkOf(1, "1")}</td>`));
});

test("a handoff found by the search writes its session with its name", async () => {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const page = await pageOf(portal, "?search=was%20done");

	assert.ok(page.includes(`handoff of ${SESSION_2}, at`));
});

// The Item page

// The panel of a heading, which may have a count after its words, up to the
// next panel.
function panelOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading} `);
	assert.notEqual(start, -1, `The page has no panel ${heading}.`);
	return page.slice(start, page.indexOf("<h2>", start + 1));
}

test("a note says who wrote it with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/items/AP-1");

	assert.match(page, new RegExp(`</span>, ${escapedForRegExp(SESSION_2)}</p>`));
});

test("the closing note says who wrote it with its name", async () => {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/items/AP-1/finish", {
		session: 2,
		closingNote: "Done.",
	});

	const page = await pageOf(portal, "/items/AP-1");

	assert.equal(
		page.split(`</span>, ${SESSION_2}</p>`).length - 1,
		2,
		"the note and the closing note",
	);
});

test("Time writes the holder with its name in its column and in the pointer of its stretch", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/items/AP-1");

	const time = sectionOf(page, "Time");
	assert.ok(time.includes(`<tr><td>${SESSION_2}</td>`));
	assert.ok(time.includes(`title="session 2 ${WRITTEN_NAME}"`));
});

test("Commits writes the session of a commit with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/items/AP-1");

	assert.ok(panelOf(page, "Commits").includes(`<td>${SESSION_2}</td>`));
});

test("History writes who did each thing with its name", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/items/AP-1");

	assert.ok(
		sectionOf(page, "History").includes(`<td>${SESSION_2}</td><td>claimed`),
	);
});

test("Cost keeps the number of a session alone", async () => {
	const portal = await portalWithSessionHoldingAP1();
	await claim(portal, "AP-1", { session: 1, sessionName: NAME });
	portal.atMinute(10);
	await portal.postLogs(batchOfMain());

	const page = await pageOf(portal, "/items/AP-1");

	const cost = sectionOf(page, "Cost");
	assert.ok(cost.includes(`<td>${linkOf(1, "1")}</td>`));
	assert.ok(!cost.includes("s-name"));
});

function batchOfMain() {
	return batchOf(mainRequest(4, 2));
}

// The Session page

test("the Session page's tab, head and handoff write the session with its name, and its top line the number alone", async () => {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const page = await pageOf(portal, "/sessions/2");

	assert.ok(page.includes(`<title>Session 2 ${WRITTEN_NAME}</title>`));
	assert.ok(
		page.includes(
			`<h2 class="subject-title">Session 2 <span class="s-name">${WRITTEN_NAME}</span> <span class="muted">Claude Code</span></h2>`,
		),
	);
	assert.ok(page.includes('<span class="where">Session 2</span>'));
	assert.ok(
		page.includes(
			`<span class="name">${linkOf(2, "Session 2", WRITTEN_NAME)}</span><span class="muted">handed off at</span>`,
		),
	);
});

test("the Session page says each naming in a sentence, oldest first, after how the session was last seen", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/sessions/2");

	assert.ok(
		page.includes(
			`, 0 s ago. Named itself <span class="s-name">&quot;${OLDER_NAME}&quot;</span> at <span class="time">12:00:00</span>. Named itself <span class="s-name">${WRITTEN_NAME}</span> at <span class="time">12:01:00</span>.</p>`,
		),
	);
});

test("a session that never named itself has no sentence of a naming, and its page reads as before", async () => {
	const page = await pageOf(await portalWithSessionNamedAgain(), "/sessions/1");

	assert.ok(!page.includes("Named itself"));
	assert.ok(page.includes("<title>Session 1</title>"));
	assert.ok(
		page.includes(
			'<h2 class="subject-title">Session 1 <span class="muted">Claude Code</span></h2>',
		),
	);
});

// The Quality and the Retrospective pages

// Session 2, named NAME, started retrospective 1 and holds it.
async function portalWithRetrospective(): Promise<Portal> {
	const portal = await portalWithSessionNamedAgain();
	await portal.post("/projects/AP/items/AP-1/release", { session: 2 });
	await portal.post("/projects/AP/retrospectives", { session: 2 });
	return portal;
}

test("Retrospectives writes who started one, who holds it and the line that it is under way with the name", async () => {
	const page = await pageOf(await portalWithRetrospective(), "/totals");

	const retrospectives = sectionOf(page, "Retrospectives");
	assert.ok(retrospectives.includes(`<td data-sort="2">${SESSION_2}</td>`));
	assert.ok(
		retrospectives.includes(`<div class="muted">held by ${SESSION_2}</div>`),
	);
	assert.ok(
		retrospectives.includes(
			`<p>Retrospective 1 is under way, held by ${SESSION_2}.</p>`,
		),
	);
});

test("the Retrospective page writes who holds it, who started it and who did each thing with the name", async () => {
	const page = await pageOf(
		await portalWithRetrospective(),
		"/retrospectives/1",
	);

	assert.ok(page.includes(`<div class="muted">held by ${SESSION_2}</div>`));
	assert.ok(page.includes(`, started by ${SESSION_2} at`));
	assert.ok(sectionOf(page, "History").includes(`<td>${SESSION_2}</td>`));
});

// The Slice and the Epic pages

for (const group of ["slices", "epics"]) {
	test(`the History of one of the ${group} writes who did each thing with the name`, async () => {
		const portal = await portalWithSessionNamedAgain();
		await portal.post(`/projects/AP/${group}`, {
			...task("A group"),
			session: 2,
		});

		const page = await pageOf(portal, `/${group}/1`);

		assert.ok(sectionOf(page, "History").includes(`<td>${SESSION_2}</td>`));
	});
}
