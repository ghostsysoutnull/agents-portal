import assert from "node:assert/strict";
import { test } from "node:test";
import { ProjectsView } from "../../src/pages/projects-view.ts";
import type {
	ProjectStandingAnswer,
	StandingsAnswer,
} from "../../src/pages/standings-answer.ts";
import {
	handoffSections,
	Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";

async function projectsPage(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/");
	return text;
}

// The page made straight from an answer, for figures no test portal reaches.
function pageOf(projects: readonly ProjectStandingAnswer[]): string {
	const answer: StandingsAnswer = { asOf: "2026-12-04T12:00:00Z", projects };
	return new ProjectsView(answer, "UTC").render().toString();
}

function standing(
	changes: Partial<ProjectStandingAnswer> = {},
): ProjectStandingAnswer {
	return {
		key: "AP",
		name: "Agents Portal",
		counts: { open: 0, started: 0, done: 0 },
		openDefects: 0,
		liveSessions: 0,
		...changes,
	};
}

// The text of each cell of each project's row. A row breaks its line after its
// first cell.
function rowsOf(page: string): string[][] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(page)?.[1] ?? "";
	return body
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			row
				.split(/<\/td>\s*<td[^>]*>/)
				.map((cell) => cell.replace(/<[^>]*>/g, "").trim()),
		);
}

// The head line beside "Projects", or nothing.
function howManyLineOf(page: string): string | undefined {
	return /<h1>Projects<\/h1>\n([^\n]*)\n<\/div>/.exec(page)?.[1];
}

// The project AP, as its row has every cell filled:
// - AP-1 started by session 2, AP-2 done by session 1, and AP-3, a defect, open;
// - session 1 handed off at noon, and session 2 is live;
// - the page loaded at 12:20.
async function portalWithAFullRow(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/finish", { session: 1 });
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(20);
	return portal;
}

test("the Projects page is an HTML page at the portal's first address", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/");

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Projects page is behind the same door as the REST API", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/", "http://evil.example:4270");

	assert.equal(page.status, 403);
});

test("the Projects page's title in the browser's tab is the portal's name", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectsPage(portal);

	assert.match(page, /<title>Agents Portal<\/title>/);
});

test("the head reads nothing beside Projects with no project", async () => {
	const portal = new Portal();

	const page = await projectsPage(portal);

	assert.equal(howManyLineOf(page), "");
});

test("the head says there is 1 project on this portal", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await projectsPage(portal);

	assert.equal(
		howManyLineOf(page),
		'<div class="muted small"><p>1 project on this portal.</p></div>',
	);
});

test("the head says how many projects are on this portal", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectsPage(portal);

	assert.equal(
		howManyLineOf(page),
		'<div class="muted small"><p>2 projects on this portal.</p></div>',
	);
});

test("the head's count of a thousand projects and more has its thousands separated", () => {
	const projects = Array.from({ length: 1234 }, (_, index) =>
		standing({ key: `P${index}` }),
	);

	const page = pageOf(projects);

	assert.match(page, /<p>1,234 projects on this portal\.<\/p>/);
});

test("the head says when the page was loaded, as a clock", async () => {
	const portal = new Portal();
	portal.atMinute(3);

	const page = await projectsPage(portal);

	assert.match(
		page,
		/<div class="status">\n<div class="freshness asof" title="This page does not update itself\. Reload to see it as it is now\."><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span> <span class="muted small">· reload to see it now<\/span><\/div>\n<\/div>/,
	);
});

test("with no project the panel has no table and reads No project yet", async () => {
	const portal = new Portal();

	const page = await projectsPage(portal);

	assert.match(
		page,
		/<section class="panel"><h2>Projects<\/h2><div class="panel-body">\n<p class="muted">No project yet\.<\/p>\n<\/div><\/section>/,
	);
	assert.doesNotMatch(page, /<table/);
});

test("the table's columns are Project, Work items, Done, Open defects, Live sessions and Last handoff", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectsPage(portal);

	assert.match(
		page,
		/<table class="projects">\n<thead><tr><th>Project<\/th><th>Work items<\/th><th>Done<\/th><th class="number">Open defects<\/th><th class="number">Live sessions<\/th><th>Last handoff<\/th><\/tr><\/thead>/,
	);
});

test("the projects are listed in the order they were created", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectsPage(portal);

	assert.deepEqual(
		rowsOf(page).map((row) => row[0]),
		[
			"Agents Portal APActivity · Quality",
			"Another project XYActivity · Quality",
		],
	);
});

test("a project's row has its name, key and links, its figures, its bar, its open defects, its live sessions and its last handoff", async () => {
	const portal = await portalWithAFullRow();

	const page = await projectsPage(portal);

	assert.ok(
		page.includes(`<tr><td><a href="/projects/AP">Agents Portal</a> <span class="key">AP</span><div class="small"><a href="/projects/AP/activity">Activity</a> <span class="muted">·</span> <a href="/projects/AP/totals">Quality</a></div></td>
<td><div class="figures mini"><div class="figure grey"><span class="figure-number">1</span> open</div><div class="figure amber"><span class="figure-number">1</span> started</div><div class="figure green"><span class="figure-number">1</span> done</div></div></td><td class="progress"><span class="meter l1"><span class="meter-fill" style="width:33%"></span><span class="pct">33%</span></span><span class="count-of">1 of 3</span></td><td class="number"><span class="red">1</span></td><td class="number"><a href="/projects/AP/activity"><span class="green">1</span></a></td><td class="time"><a href="/projects/AP/sessions/1">session 1</a>, 12:00:00, 20 min ago</td></tr>
`),
	);
});

test("a project with no work item, no session and no handoff reads 0 of each, no bar, none and no handoff yet", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "TRY", name: "Trial" });

	const page = await projectsPage(portal);

	assert.ok(
		page.includes(`<tr><td><a href="/projects/TRY">Trial</a> <span class="key">TRY</span><div class="small"><a href="/projects/TRY/activity">Activity</a> <span class="muted">·</span> <a href="/projects/TRY/totals">Quality</a></div></td>
<td><div class="figures mini"><div class="figure grey"><span class="figure-number">0</span> open</div><div class="figure amber"><span class="figure-number">0</span> started</div><div class="figure green"><span class="figure-number">0</span> done</div></div></td><td class="progress"><span class="muted">no work items yet</span></td><td class="number"><span class="muted">0</span></td><td class="number"><span class="muted">none</span></td><td class="time"><span class="muted">no handoff yet</span></td></tr>
`),
	);
});

test("a project whose work items are all archived reads as one with none", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("A task"));
	await portal.post("/projects/AP/items/AP-1/archive", {});

	const page = await projectsPage(portal);

	assert.deepEqual(rowsOf(page)[0]?.slice(1, 3), [
		"0 open0 started0 done",
		"no work items yet",
	]);
});

test("the share of work items done is rounded down", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("A third task"));
	for (const item of ["AP-1", "AP-2"]) {
		await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
		await portal.post(`/projects/AP/items/${item}/finish`, { session: 1 });
	}

	const page = await projectsPage(portal);

	assert.match(
		page,
		/<span class="pct">66%<\/span><\/span><span class="count-of">2 of 3<\/span>/,
	);
});

test("a last handoff of another day has its date before its time", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atTimeAfterNoon({ hours: 13 });

	const page = await projectsPage(portal);

	assert.match(
		page,
		/<td class="time"><a href="\/projects\/AP\/sessions\/1">session 1<\/a>, 2026-12-04 12:00:00, 13 h 0 min ago<\/td>/,
	);
});

test("a figure, an open defect count and a live session count of a thousand and more have their thousands separated", () => {
	const page = pageOf([
		standing({
			counts: { open: 1000, started: 1001, done: 1002 },
			openDefects: 1003,
			liveSessions: 1004,
		}),
	]);

	assert.deepEqual(rowsOf(page)[0]?.slice(1, 5), [
		"1,000 open1,001 started1,002 done",
		"33%1,002 of 3,003",
		"1,003",
		"1,004",
	]);
});

test("the table's cells stand in the middle of their row", async () => {
	const portal = new Portal();

	const page = await projectsPage(portal);

	assert.match(page, /\.projects td \{ vertical-align:middle; \}/);
});

test("a last handoff of a session with a name reads the name after the number, inside the link", () => {
	const page = pageOf([
		standing({
			lastHandoff: {
				session: 52,
				sessionName: "portal's own folder",
				at: "2026-12-04T11:00:00Z",
			},
		}),
	]);

	assert.ok(
		page.includes(
			`<a class="s-link" href="/projects/AP/sessions/52"><span class="s-num">session 52</span> <span class="s-name">portal&#39;s own folder</span></a>, 11:00:00`,
		),
	);
});

test("a last handoff of a session with no name reads its number alone", () => {
	const page = pageOf([
		standing({
			lastHandoff: { session: 52, at: "2026-12-04T11:00:00Z" },
		}),
	]);

	assert.ok(
		page.includes(
			`<a href="/projects/AP/sessions/52">session 52</a>, 11:00:00`,
		),
	);
});

test("the standings give the name of the last handoff's session beside its number", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "session names",
	});
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const { body } = await portal.get("/standings");

	assert.equal(body.projects[0].lastHandoff.sessionName, "session names");
});

test("the standings give no name for a last handoff of a session with none", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const { body } = await portal.get("/standings");

	assert.equal("sessionName" in body.projects[0].lastHandoff, false);
});
