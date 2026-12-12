import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	AllProjectsActivityAnswer,
	AllProjectsQuestionAnswer,
	ProjectOnTimelineAnswer,
} from "../../src/pages/all-projects-activity-answer.ts";
import { portalWithTwoProjects } from "../api/all-projects-portal.ts";
import { Portal, task } from "../api/portal.ts";
import { answerOf, pageOf, projectOf } from "./all-projects-fixtures.ts";
import { laneOf } from "./timeline-fixtures.ts";

// The panel "Waiting for you" of the Activity page of all projects, and the
// dialog in which its questions are opened and answered. The answer's time is
// 12:00:00.

const ANOTHER_PROJECT = projectOf({
	key: "XY",
	name: "Another project",
	colour: 2,
	sessions: [],
});

// Question 330 of AP, asked by session 88 on AP-297 five minutes before the
// answer's time.
function questionOf(
	changes: Partial<AllProjectsQuestionAnswer> = {},
): AllProjectsQuestionAnswer {
	return {
		project: "AP",
		number: 330,
		session: 88,
		sessionName: "all-projects activity",
		item: "AP-297",
		itemTitle: "The scope and the design",
		text: "Is the scope agreed?\nA. Yes\nB. No",
		options: ["A", "B"],
		askedAt: "2026-12-04T11:55:00Z",
		...changes,
	};
}

function answerWith(
	questions: readonly AllProjectsQuestionAnswer[],
	projects: readonly ProjectOnTimelineAnswer[] = [projectOf(), ANOTHER_PROJECT],
): AllProjectsActivityAnswer {
	return { ...answerOf(projects), questions };
}

function panelOf(page: string): string {
	return (
		/<section class="panel[^"]*"><h2>Waiting for you[\s\S]*?<\/section>/.exec(
			page,
		)?.[0] ?? ""
	);
}

function rowsOf(page: string): string[] {
	return [...panelOf(page).matchAll(/<tr style[\s\S]*?<\/tr>/g)].map(
		([row]) => row,
	);
}

// The cells of the first row, as the page writes them.
function cellsOf(page: string): string[] {
	return [
		...(rowsOf(page)[0] ?? "").matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g),
	].map(([, cell = ""]) => cell);
}

function dataOf(page: string): Record<string, unknown>[] {
	const markup =
		/<script type="application\/json" id="waiting-questions">([\s\S]*?)<\/script>/.exec(
			page,
		)?.[1] ?? "[]";
	return JSON.parse(markup);
}

function mainOf(page: string): string {
	return /<main class="wide">[\s\S]*<\/main>/.exec(page)?.[0] ?? "";
}

// The panel

test("the panel is the page's first, above Timeline", () => {
	const page = pageOf(answerWith([questionOf()]));

	const panels = [...mainOf(page).matchAll(/<h2>([A-Z][a-z]+)/g)].map(
		([, heading]) => heading,
	);
	assert.deepEqual(panels, ["Waiting", "Timeline", "Work", "Feed"]);
});

test("with no question the panel reads one muted line, without its amber or a table, and nothing beside its heading", () => {
	const page = pageOf(answerWith([]));

	assert.equal(
		panelOf(page),
		'<section class="panel"><h2>Waiting for you</h2><div class="panel-body">\n<p class="muted">No session waits for you.</p>\n</div></section>',
	);
});

test("with no project the panel reads the same muted line, above No project yet.", () => {
	const page = pageOf(answerWith([], []));

	assert.match(
		mainOf(page),
		/<h2>Waiting for you<\/h2><div class="panel-body">\n<p class="muted">No session waits for you.<\/p>\n<\/div><\/section>\n<section class="panel[^"]*"><h2>Timeline<\/h2><div class="panel-body">\n<p class="muted">No project yet.<\/p>/,
	);
});

test("with a question the panel has its amber, and its table's four headings", () => {
	const panel = panelOf(pageOf(answerWith([questionOf()])));

	assert.match(panel, /^<section class="panel waiting">/);
	assert.match(
		panel,
		/<table class="waits">\n<thead><tr><th>Project<\/th><th>Session<\/th><th>Question<\/th><th>Waits<\/th><\/tr><\/thead>/,
	);
});

for (const [count, words] of [
	[1, "1 question"],
	[3, "3 questions"],
	[1200, "1,200 questions"],
] as const) {
	test(`beside the heading, ${count} waiting reads ${words}`, () => {
		const questions = Array.from({ length: count }, (_, place) =>
			questionOf({ number: place + 1 }),
		);

		const page = pageOf(answerWith(questions));

		assert.match(
			panelOf(page),
			new RegExp(
				`<h2>Waiting for you <span class="count">${words}</span></h2>`,
			),
		);
	});
}

test("a row is in its project's colour, with the project's key and name leading to its Activity page with this page's window and models", () => {
	const page = pageOf(answerWith([questionOf({ project: "XY" })]), {
		minutes: "10",
		modelsHidden: true,
	});

	assert.match(rowsOf(page)[0] ?? "", /^<tr style="--proj:var\(--proj-2\)">/);
	assert.equal(
		cellsOf(page)[0],
		'<a class="pname" href="/projects/XY/activity?minutes=10&amp;models=hidden"><span class="pkey">XY</span> Another project</a>',
	);
});

test("the project's cell is td.proj, and the session's td.who", () => {
	const page = pageOf(answerWith([questionOf()]));

	assert.match(
		rowsOf(page)[0] ?? "",
		/^<tr [^>]*><td class="proj">.*<\/td><td class="who">/,
	);
});

test("the session is written with its name, linked to its page in the question's project", () => {
	const page = pageOf(answerWith([questionOf({ project: "XY" })]));

	assert.equal(
		cellsOf(page)[1],
		'<a class="s-link" href="/projects/XY/sessions/88"><span class="s-num">session 88</span> <span class="s-name">all-projects activity</span></a>',
	);
});

test("a session with no name is its number alone", () => {
	const page = pageOf(answerWith([questionOf({ sessionName: undefined })]));

	assert.equal(
		cellsOf(page)[1],
		'<a href="/projects/AP/sessions/88">session 88</a>',
	);
});

test("the question: Question N opens it, then the first line of its text, and under them the work item it was asked on", () => {
	const page = pageOf(answerWith([questionOf()]));

	assert.equal(
		cellsOf(page)[2],
		'<button type="button" class="q-open" data-project="AP" data-question="330" title="Open question 330 and answer it">Question 330</button> <span class="muted">·</span> Is the scope agreed?<div class="said muted">on <a href="/projects/AP/items/AP-297">AP-297</a>, The scope and the design</div>',
	);
});

test("a text that starts with white space and line breaks shows its first line with words", () => {
	const page = pageOf(answerWith([questionOf({ text: "\n  \nWhich?\n" })]));

	assert.match(
		cellsOf(page)[2] ?? "",
		/<\/button> <span class="muted">·<\/span> Which\?<div/,
	);
});

test("a work item with no title is its id alone", () => {
	const page = pageOf(answerWith([questionOf({ itemTitle: undefined })]));

	assert.match(
		cellsOf(page)[2] ?? "",
		/<div class="said muted">on <a href="\/projects\/AP\/items\/AP-297">AP-297<\/a><\/div>$/,
	);
});

test("a question of a session that held nothing has no line under its words", () => {
	const page = pageOf(
		answerWith([questionOf({ item: undefined, itemTitle: undefined })]),
	);

	assert.doesNotMatch(cellsOf(page)[2] ?? "", /<div/);
});

test("it waits, in amber, for as long as from its asking to the answer's time, and since the time of day it was asked", () => {
	const page = pageOf(answerWith([questionOf()]));

	assert.equal(
		cellsOf(page)[3],
		'<span class="tl-waits">for 5 min</span><div class="said muted">since 11:55:00</div>',
	);
});

test("a question asked on another day has the date before its time", () => {
	const page = pageOf(
		answerWith([questionOf({ askedAt: "2026-12-03T23:50:00Z" })]),
	);

	assert.match(
		cellsOf(page)[3] ?? "",
		/<div class="said muted">since 2026-12-03 23:50:00<\/div>$/,
	);
});

test("the rows are in the answer's order, whichever project each is of", () => {
	const page = pageOf(
		answerWith([
			questionOf({ project: "XY", number: 4 }),
			questionOf({ project: "AP", number: 9 }),
		]),
	);

	assert.deepEqual(
		rowsOf(page).map((row) => /data-question="(\d+)"/.exec(row)?.[1]),
		["4", "9"],
	);
});

// The same number in two projects

const SAME_NUMBER = answerWith([
	questionOf({ project: "AP", number: 5, text: "Of AP?" }),
	questionOf({ project: "XY", number: 5, text: "Of XY?", sessionName: "xy" }),
]);

test("the same number waits in two projects: each row's words open the question of its own project", () => {
	const page = pageOf(SAME_NUMBER);

	assert.deepEqual(
		rowsOf(page).map((row) =>
			/<button[^>]*data-project="([^"]*)" data-question="(\d+)"/
				.exec(row)
				?.slice(1),
		),
		[
			["AP", "5"],
			["XY", "5"],
		],
	);
});

test("the same number waits in two projects: the page's data holds both apart, each with the address of its project's questions", () => {
	const data = dataOf(pageOf(SAME_NUMBER));

	assert.deepEqual(
		data.map(({ project, number, questionsAddress, text }) => ({
			project,
			number,
			questionsAddress,
			text,
		})),
		[
			{
				project: "AP",
				number: 5,
				questionsAddress: "/api/projects/AP/questions",
				text: "Of AP?",
			},
			{
				project: "XY",
				number: 5,
				questionsAddress: "/api/projects/XY/questions",
				text: "Of XY?",
			},
		],
	);
});

test("the same number waits in two projects: each lane's words open the question of the lane's project", () => {
	const waiting = laneOf({
		session: { number: 1 },
		questions: [
			{
				number: 5,
				text: "Which?",
				askedAt: "2026-12-04T11:55:00Z",
				state: "open",
			},
		],
	});
	const page = pageOf(
		answerWith(
			[],
			[
				projectOf({ sessions: [waiting] }),
				{ ...ANOTHER_PROJECT, sessions: [waiting] },
			],
		),
	);

	assert.deepEqual(
		[...page.matchAll(/<span class="tl-waits">(<button.*?)<\/span>/g)].map(
			([, words]) => words,
		),
		["AP", "XY"].map(
			(project) =>
				`<button type="button" class="q-open" data-project="${project}" data-question="5" title="Open question 5 and answer it">? waits for your answer, for 5 min</button>`,
		),
	);
});

test("the dialog says the project's name before the session", () => {
	const [, ofXY] = dataOf(pageOf(SAME_NUMBER));

	assert.equal(
		ofXY?.about,
		'Another project · session 88 "xy", on AP-297 (The scope and the design) · waits for 5 min',
	);
});

test("with no question the page's data is an empty list", () => {
	assert.deepEqual(dataOf(pageOf(answerWith([]))), []);
});

// The dialog

test("the dialog stands outside <main>, with no one address for its questions, and its script after it", () => {
	const page = pageOf(answerWith([]));

	assert.ok(!mainOf(page).includes("<dialog"));
	assert.ok(page.includes('<dialog class="q-dialog" id="q-dialog">\n<header>'));
	const scriptAt = page.indexOf('document.getElementById("q-dialog")');
	assert.ok(scriptAt > page.indexOf("<dialog"));
});

test("the dialog's lines are a project's, word for word", () => {
	const page = pageOf(answerWith([]));

	assert.ok(
		page.includes(
			'<p class="q-foot muted q-terminal" hidden>Answer at the terminal of <span class="q-session"></span>.</p>',
		),
	);
	assert.ok(
		page.includes(
			'<p class="q-gone" hidden>Question <span class="q-number"></span> is no longer open.</p>',
		),
	);
});

test("the page carries the panel's styles", () => {
	const page = pageOf(answerWith([]));

	for (const style of [
		".panel.waiting {",
		".panel.waiting h2 {",
		".waits td {",
		"table:not(.feed) td.proj {",
	]) {
		assert.ok(page.includes(style), style);
	}
});

// The page at /activity

test("at /activity, the same number in two projects is two rows and two entries of the data, each of its project", async () => {
	const portal = await portalWithTwoProjects();
	for (const project of ["AP", "XY"]) {
		await portal.post(`/projects/${project}/questions`, {
			session: 1,
			text: `Of ${project}?`,
			options: ["A", "B"],
		});
	}

	const { text } = await portal.getPage("/activity");

	assert.deepEqual(
		dataOf(text).map(({ project, number }) => `${project} ${number}`),
		["AP 1", "XY 1"],
	);
	assert.deepEqual(
		rowsOf(text).map((row) => /Of [A-Z]+\?/.exec(row)?.[0]),
		["Of AP?", "Of XY?"],
	);
});

test("at /activity, a question asked on a work item since finished shows the work item it was asked on", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/AP/items", task("The next task"));
	await portal.post("/projects/AP/questions", { session: 1, text: "Which?" });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const { text } = await portal.getPage("/activity");

	assert.match(
		rowsOf(text)[0] ?? "",
		/<div class="said muted">on <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a>, A task of AP<\/div>/,
	);
});

test("at /activity with no project at all, the panel reads that no session waits", async () => {
	const { text } = await new Portal().getPage("/activity");

	assert.match(
		panelOf(text),
		/<p class="muted">No session waits for you.<\/p>/,
	);
});
