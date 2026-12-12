import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	FeedEntry,
	LiveSession,
} from "../../src/pages/activity-answer.ts";
import type {
	AllProjectsActivityAnswer,
	AllProjectsFeedEntry,
	AllProjectsWorkItemAnswer,
	ProjectOnTimelineAnswer,
} from "../../src/pages/all-projects-activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import type { TimelineRunAnswer } from "../../src/pages/timeline-answer.ts";
import { UnderWayTable } from "../../src/pages/under-way-table.ts";
import { portalWithTwoProjects } from "../api/all-projects-portal.ts";
import { task } from "../api/portal.ts";
import { answerOf, pageOf, projectOf } from "./all-projects-fixtures.ts";
import { AS_OF, laneOf, runOf } from "./timeline-fixtures.ts";

// The panels "Work" and "Feed" of the Activity page of all projects. The
// answer's time is 12:00:00.

const AP = projectOf({ sessions: [laneOf({ session: { number: 1 } })] });

const XY = projectOf({
	key: "XY",
	name: "Another project",
	colour: 2,
	sessions: [laneOf({ session: { number: 1 } })],
});

const times = new TimeText("UTC", AS_OF);

// Claimed by session 1 three minutes before the answer.
function claimedOf(item: string): FeedEntry {
	return {
		at: "2026-12-04T11:57:00Z",
		what: "item-claimed",
		session: 1,
		item,
		itemTitle: "The title",
	};
}

// The project's first work item, held by its session 1 for 14 minutes.
function heldOf(
	project: string,
	changes: Partial<AllProjectsWorkItemAnswer> = {},
): AllProjectsWorkItemAnswer {
	const id = `${project}-1`;
	return {
		project,
		id,
		kind: "feature",
		title: "The title",
		heldBy: 1,
		heldSince: "2026-12-04T11:46:00Z",
		last: claimedOf(id),
		...changes,
	};
}

// A line of the project's feed: its first work item claimed.
function lineOf(project: string): AllProjectsFeedEntry {
	return { project, ...claimedOf(`${project}-1`) };
}

function answerWith(
	{
		work = [],
		feed = [],
	}: Partial<Pick<AllProjectsActivityAnswer, "work" | "feed">>,
	projects: readonly ProjectOnTimelineAnswer[] = [AP, XY],
): AllProjectsActivityAnswer {
	return { ...answerOf(projects), work, feed };
}

function panelOf(page: string, heading: string): string {
	return (
		new RegExp(
			`<section class="panel"><h2>${heading}[\\s\\S]*?</section>`,
		).exec(page)?.[0] ?? ""
	);
}

function workPanelOf(answer: AllProjectsActivityAnswer): string {
	return panelOf(pageOf(answer), "Work");
}

function feedPanelOf(answer: AllProjectsActivityAnswer): string {
	return panelOf(pageOf(answer), "Feed");
}

function rowsOf(panel: string): string[] {
	return [...panel.matchAll(/<tr style[\s\S]*?<\/tr>/g)].map(([row]) => row);
}

// The cells of a row after the cell of its project.
function cellsAfterProject(row: string): string {
	return row
		.replace(
			/^<tr[^>]*>(<td class="time">.*?<\/td>)?<td class="proj">.*?<\/td>/,
			"$1",
		)
		.replace(/<\/tr>$/, "");
}

// The panel "Work"

test("Work stands under Timeline, and Feed under it, the page's last panel", () => {
	const page = pageOf(answerWith({}));

	const headings = [...page.matchAll(/<h2>([A-Z][a-z]+)/g)].map(
		([, heading]) => heading,
	);
	assert.deepEqual(headings.slice(-3), ["Timeline", "Work", "Feed"]);
});

test("with no work item held, the heading is Work alone and one muted line stands in place of the table", () => {
	assert.equal(
		workPanelOf(answerWith({})),
		'<section class="panel"><h2>Work</h2><div class="panel-body">\n<p class="muted">No work item is held.</p>\n</div></section>',
	);
});

for (const [work, words] of [
	[[heldOf("AP")], "1 held, in 1 project"],
	[[heldOf("AP"), heldOf("XY")], "2 held, in 2 projects"],
	[
		[heldOf("AP"), heldOf("AP", { id: "AP-2", heldBy: 2 })],
		"2 held, in 1 project",
	],
	[
		Array.from({ length: 1200 }, () => heldOf("XY")),
		"1,200 held, in 1 project",
	],
] as const) {
	test(`beside the heading Work, ${words}`, () => {
		const panel = workPanelOf(answerWith({ work }));

		assert.match(
			panel,
			new RegExp(`<h2>Work <span class="count">${words}</span></h2>`),
		);
	});
}

test("the table of the held work items has five headings, the project first", () => {
	const panel = workPanelOf(answerWith({ work: [heldOf("AP")] }));

	assert.match(
		panel,
		/<thead><tr><th>Project<\/th><th>Work item<\/th><th>Held by<\/th><th>At work on it now<\/th><th>Last thing that happened<\/th><\/tr><\/thead>/,
	);
});

test("a row for each held work item, in the answer's order", () => {
	const work = [heldOf("AP"), heldOf("XY")];

	const rows = rowsOf(workPanelOf(answerWith({ work })));

	assert.deepEqual(
		rows.map((row) => /items\/([A-Z]+-\d+)/.exec(row)?.[1]),
		["AP-1", "XY-1"],
	);
});

test("a work item's project is its key on a patch of its colour and its name, one link to its Activity page, on its band", () => {
	const [row] = rowsOf(workPanelOf(answerWith({ work: [heldOf("XY")] })));

	assert.match(
		row ?? "",
		/^<tr style="--proj:var\(--proj-2\)"><td class="proj"><a class="pname" href="\/projects\/XY\/activity\?minutes=2"><span class="pkey">XY<\/span> Another project<\/a><\/td>/,
	);
});

test("the four cells after the project are those of the project's own page, word for word", () => {
	const workItem = heldOf("XY");
	const sessions: LiveSession[] = [
		{
			session: { number: 1, agent: "Claude Code", lastSignOfLife: AS_OF },
			runs: [{ ...runOf(), usage: [] }],
		},
	];
	const lanes = [laneOf({ session: { number: 1 }, runs: [runOf()] })];

	const [row] = rowsOf(
		workPanelOf(
			answerWith({ work: [workItem] }, [AP, { ...XY, sessions: lanes }]),
		),
	);

	const ofProject = new UnderWayTable(times, "XY")
		.render([workItem], sessions)
		.toString();
	assert.equal(
		cellsAfterProject(row ?? ""),
		/<tbody><tr>(.*)<\/tr>/.exec(ofProject)?.[1],
	);
});

test("a held work item of the second project whose session waits: its opener carries the second project, and its links lead into it", () => {
	const workItem = heldOf("XY", {
		question: { number: 4, askedAt: "2026-12-04T11:57:00Z" },
	});

	const [row = ""] = rowsOf(workPanelOf(answerWith({ work: [workItem] })));

	assert.match(
		row,
		/<div class="said"><button type="button" class="q-open" data-project="XY" data-question="4" title="Open question 4 and answer it">waits for you for 3 min<\/button><\/div>/,
	);
	const links = [...row.matchAll(/href="([^"]*)"/g)].map(([, href]) => href);
	assert.deepEqual(links, [
		"/projects/XY/activity?minutes=2",
		"/projects/XY/items/XY-1",
		"/projects/XY/sessions/1",
		"/projects/XY/sessions/1",
	]);
});

test("two projects each with a session 1 that holds a work item: each row lists its own session's runs", () => {
	const developer = runOf({ subAgentId: "d1", subAgentType: "developer" });
	const reviewer = runOf({ subAgentId: "r1", subAgentType: "reviewer" });
	const projects = [
		{
			...AP,
			sessions: [laneOf({ session: { number: 1 }, runs: [developer] })],
		},
		{ ...XY, sessions: [laneOf({ session: { number: 1 }, runs: [reviewer] })] },
	];

	const rows = rowsOf(
		workPanelOf(answerWith({ work: [heldOf("AP"), heldOf("XY")] }, projects)),
	);

	const marks = rows.map((row) =>
		[
			...row.matchAll(
				/<span class="mark [a-z]+">(developer|reviewer)<\/span>/g,
			),
		].map(([, mark]) => mark),
	);
	assert.deepEqual(marks, [["developer"], ["reviewer"]]);
});

test("a sub-agent that started again is running for the time since it started again", () => {
	const startedAgain: TimelineRunAnswer = runOf({
		subAgentId: "d1",
		subAgentType: "developer",
		startedAt: "2026-12-04T11:00:00Z",
		startedAgainAt: "2026-12-04T11:58:00Z",
	});
	const lanes = [laneOf({ session: { number: 1 }, runs: [startedAgain] })];

	const panel = workPanelOf(
		answerWith({ work: [heldOf("AP")] }, [{ ...AP, sessions: lanes }]),
	);

	assert.match(panel, /developer<\/span> running for 2 min, no data/);
});

test("a held work item whose session has no run that has not finished reads none", () => {
	const finished = runOf({ finishedAt: "2026-12-04T11:59:30Z" });
	const lanes = [laneOf({ session: { number: 1 }, runs: [finished] })];

	const panel = workPanelOf(
		answerWith({ work: [heldOf("AP")] }, [{ ...AP, sessions: lanes }]),
	);

	assert.match(panel, /<td class="who"><span class="muted">none<\/span><\/td>/);
});

// The panel "Feed"

test("with no line, the heading is Feed alone and the panel reads one muted line", () => {
	assert.equal(
		feedPanelOf(answerWith({})),
		'<section class="panel"><h2>Feed</h2><div class="panel-body">\n<p class="muted">Nothing has happened yet.</p>\n</div></section>',
	);
});

for (const [count, words] of [
	[1, "the last thing, of all projects"],
	[7, "the last 7 things, of all projects"],
	[20, "the last 20 things, of all projects"],
] as const) {
	test(`beside the heading Feed, ${count} lines read ${words}`, () => {
		const feed = Array.from({ length: count }, () => lineOf("AP"));

		const panel = feedPanelOf(answerWith({ feed }));

		assert.match(
			panel,
			new RegExp(`<h2>Feed <span class="count">${words}</span></h2>`),
		);
		assert.equal(rowsOf(panel).length, count);
	});
}

test("the feed's table has four headings, the project after the time", () => {
	const panel = feedPanelOf(answerWith({ feed: [lineOf("AP")] }));

	assert.match(
		panel,
		/<table class="feed">\n<thead><tr><th>Time<\/th><th>Project<\/th><th>Who<\/th><th>What happened<\/th><\/tr><\/thead>/,
	);
});

test("a line has the project's colour and the stripe of what happened, then the time and the project", () => {
	const [row] = rowsOf(feedPanelOf(answerWith({ feed: [lineOf("XY")] })));

	assert.match(
		row ?? "",
		/^<tr style="--proj:var\(--proj-2\)" class="strip-amber"><td class="time">11:57:00<\/td><td class="proj"><a class="pname" href="\/projects\/XY\/activity\?minutes=2"><span class="pkey">XY<\/span> Another project<\/a><\/td>/,
	);
});

test("a line's time, who and what happened are those of its project's own feed, word for word, with links into its project", () => {
	const line = lineOf("XY");
	const { project: _project, ...entry } = line;

	const [row] = rowsOf(feedPanelOf(answerWith({ feed: [line] })));

	const ofProject = new FeedSection(times, "XY").render([entry]).toString();
	assert.equal(
		cellsAfterProject(row ?? ""),
		/<tbody><tr class="[^"]*">(.*)<\/tr>/.exec(ofProject)?.[1],
	);
	assert.doesNotMatch(row ?? "", /\/projects\/AP\//);
});

test("the lines stand in the answer's order", () => {
	const feed = [lineOf("XY"), lineOf("AP"), lineOf("XY")];

	const rows = rowsOf(feedPanelOf(answerWith({ feed })));

	assert.deepEqual(
		rows.map((row) => /<span class="pkey">([A-Z]+)/.exec(row)?.[1]),
		["XY", "AP", "XY"],
	);
});

test("a project's name in a line leads to its Activity page with this page's window and models", () => {
	const page = pageOf(answerWith({ feed: [lineOf("XY")] }), {
		minutes: "10",
		modelsHidden: true,
	});

	const [row] = rowsOf(panelOf(page, "Feed"));

	assert.match(
		row ?? "",
		/<a class="pname" href="\/projects\/XY\/activity\?minutes=10&amp;models=hidden">/,
	);
});

test("the page tints a line of the feed in its project's colour", () => {
	const page = pageOf(answerWith({}));

	assert.match(
		page,
		/table\.feed tbody tr\[style\] \{ background:color-mix\(in srgb, var\(--proj\) 7%, transparent\); \}/,
	);
});

// Made from a real answer

test("at /activity, the held work item of each project has its row, and the feed has the lines of both", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/XY/items", task("A task of XY"));
	await portal.post("/projects/XY/items/XY-1/claim", { session: 1 });

	const { text } = await portal.getPage("/activity");

	const ids = (heading: string) =>
		rowsOf(panelOf(text, heading)).map(
			(row) => /<span class="pkey">([A-Z]+)/.exec(row)?.[1],
		);
	assert.deepEqual(ids("Work"), ["AP", "XY"]);
	assert.deepEqual([...new Set(ids("Feed"))].toSorted(), ["AP", "XY"]);
});
