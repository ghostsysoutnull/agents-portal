import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	AllProjectsActivityAnswer,
	ProjectOnTimelineAnswer,
} from "../../src/pages/all-projects-activity-answer.ts";
import { AllProjectsActivityView } from "../../src/pages/all-projects-activity-view.ts";
import type { TimelineChoice } from "../../src/pages/timeline-choice.ts";
import {
	handOffSessionOfAP,
	portalWithTwoProjects,
	requestOfAP,
} from "../api/all-projects-portal.ts";
import { Portal, task } from "../api/portal.ts";
import {
	AS_OF,
	DEFAULT_CHOICE,
	firstElementOf,
	laneOf,
	NO_SPENDING,
	runOf,
	spendingOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The answer of all projects as of AS_OF, of the last 2 minutes, with the
// projects given.
function answerOf(
	projects: readonly ProjectOnTimelineAnswer[],
	spending = NO_SPENDING,
): AllProjectsActivityAnswer {
	const { sessions: _sessions, ...window } = timelineOf([], { spending });
	return { ...window, projects };
}

// The project AP, of the first colour, with the lanes given.
function projectOf(
	changes: Partial<ProjectOnTimelineAnswer> = {},
): ProjectOnTimelineAnswer {
	return {
		key: "AP",
		name: "Agents Portal",
		colour: 1,
		spending: spendingOf(0.05),
		sessions: [laneOf()],
		...changes,
	};
}

function pageOf(
	answer: AllProjectsActivityAnswer,
	chosen: TimelineChoice = DEFAULT_CHOICE,
): string {
	return new AllProjectsActivityView(answer, chosen, "UTC").render().toString();
}

// The bar of each project, as the page writes it.
function barsOf(page: string): string[] {
	return [...page.matchAll(/<div class="tl-project">(.*?)<\/div>/g)].map(
		([, bar = ""]) => bar,
	);
}

function headingOf(page: string): string {
	return /<h2>(Timeline.*?)<\/h2>/.exec(page)?.[1] ?? "";
}

test("the page is at /activity, with its title and heading, and reads the address of all projects", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { status, text } = await portal.getPage("/activity");

	assert.equal(status, 200);
	assert.match(text, /<title>Activity of all projects<\/title>/);
	assert.match(text, /<h1>Activity of all projects<\/h1>/);
	assert.match(text, /<span class="pkey">AP<\/span> Agents Portal/);
});

test("the head has the row of links of a page of no project, with no link marked", () => {
	const page = pageOf(answerOf([projectOf()]));

	const row = /<nav class="pages"[^>]*>(.*?)<\/nav>/.exec(page)?.[1] ?? "";
	assert.match(row, /^<a href="\/">All projects<\/a><a href="\/api">/);
	assert.doesNotMatch(row, /class="here"/);
});

test("the head says when the page last updated, and has the line for a portal that does not answer, and no line of Telegram", () => {
	const page = pageOf(answerOf([projectOf()]));

	const status = /<div class="status">([\s\S]*?)\n<\/div>/.exec(page)?.[1];
	assert.match(
		status ?? "",
		/^\n<div class="freshness live"[^>]*>.*12<span class="colon">:<\/span>00.*\n<div class="freshness down"[^>]*hidden>[^\n]*<\/div>$/,
	);
});

test("the page updates itself every 5 seconds", () => {
	const page = pageOf(answerOf([projectOf()]));

	assert.match(page, /const UPDATE_INTERVAL_MS = 5000;/);
});

test("the page carries the projects' colours and the styles of a project's block", () => {
	const page = pageOf(answerOf([projectOf()]));

	assert.match(page, /--proj-1:#ff8fc7;/);
	assert.match(page, /--proj-6:#e6c9a0;/);
	assert.match(page, /\.tl-group \{/);
});

test("with no project the panel reads No project yet., with nothing beside its heading", () => {
	const page = pageOf(answerOf([]));

	assert.match(
		page,
		/<h2>Timeline<\/h2><div class="panel-body">\n<p class="muted">No project yet.<\/p>\n<\/div>/,
	);
});

test("with no project at all, the page at /activity reads No project yet.", async () => {
	const portal = new Portal();

	const { status, text } = await portal.getPage("/activity");

	assert.equal(status, 200);
	assert.match(text, /No project yet\./);
});

test("each project's block is in its colour, with its key on a patch and its name leading to its Activity page", () => {
	const page = pageOf(
		answerOf([
			projectOf(),
			projectOf({ key: "XY", name: "Another project", colour: 2 }),
		]),
	);

	assert.deepEqual(
		[...page.matchAll(/<div class="tl-group" style="([^"]*)">/g)].map(
			([, style]) => style,
		),
		["--proj:var(--proj-1)", "--proj:var(--proj-2)"],
	);
	assert.match(
		barsOf(page)[1] ?? "",
		/^<a class="pname" href="\/projects\/XY\/activity\?minutes=2"><span class="pkey">XY<\/span> Another project<\/a>/,
	);
});

test("the seventh project's block is in the first colour, as its answer gives it", () => {
	const page = pageOf(answerOf([projectOf({ key: "P7", colour: 1 })]));

	assert.match(page, /<div class="tl-group" style="--proj:var\(--proj-1\)">/);
});

test("a project's name leads to its Activity page with this page's window and models", () => {
	const page = pageOf(answerOf([projectOf()]), {
		minutes: "10",
		modelsHidden: true,
	});

	assert.match(
		barsOf(page)[0] ?? "",
		/href="\/projects\/AP\/activity\?minutes=10&amp;models=hidden"/,
	);
});

test("a bar says how many of the project's sessions are live", () => {
	const page = pageOf(
		answerOf([
			projectOf(),
			projectOf({ sessions: [laneOf(), laneOf(), laneOf()] }),
		]),
	);

	assert.deepEqual(
		barsOf(page).map(
			(bar) => /<span class="live muted">([^<]*)/.exec(bar)?.[1],
		),
		["1 session live", "3 sessions live"],
	);
});

test("a project with no live session has its bar with no live session, muted, and no lane", () => {
	const page = pageOf(answerOf([projectOf({ sessions: [] })]));

	assert.match(
		barsOf(page)[0] ?? "",
		/<span class="live muted">no live session<\/span>/,
	);
	assert.doesNotMatch(page, /class="tl-lane/);
});

test("a bar's spending is written as a lane's, with the count of model requests under the pointer", () => {
	const page = pageOf(answerOf([projectOf({ spending: spendingOf(0.05) })]));

	const figure = firstElementOf(barsOf(page)[0] ?? "", "sp-rate");
	assert.deepEqual(
		[figure.classes, figure.title],
		[
			"sp-rate muted",
			"$0.05 a minute (estimate) · 0 output tokens a minute · 1 model request, in the last 60 seconds",
		],
	);
});

test("a bar's spending of nothing is muted", () => {
	const page = pageOf(
		answerOf([
			projectOf({ spending: { costUsd: 0, outputTokens: 0, requests: 0 } }),
		]),
	);

	assert.match(
		barsOf(page)[0] ?? "",
		/<span class="sp-rate muted sp-none" [^>]*><strong>\$0\.00<\/strong> a minute<\/span>/,
	);
});

test("a bar's spending of less than a cent reads under $0.01", () => {
	const page = pageOf(answerOf([projectOf({ spending: spendingOf(0.004) })]));

	assert.match(
		barsOf(page)[0] ?? "",
		/<strong>under \$0\.01<\/strong> a minute/,
	);
});

test("a project of whose spending nothing is known reads no data, muted, with why under the pointer", () => {
	const page = pageOf(answerOf([projectOf({ spending: undefined })]));

	const figure = firstElementOf(barsOf(page)[0] ?? "", "sp-rate");
	assert.deepEqual(
		[figure.classes, figure.title, figure.text],
		[
			"sp-rate muted",
			"No model request of this project is in view.",
			"no data",
		],
	);
});

test("two projects that each have a session 1 each lead to their own session and work item", async () => {
	const portal = new Portal();
	for (const key of ["AP", "XY"]) {
		await portal.post("/projects", { key, name: `Project ${key}` });
		await portal.post(`/projects/${key}/items`, task(`A task of ${key}`));
		await portal.post(`/projects/${key}/lead`, { agent: "Claude Code" });
		await portal.post(`/projects/${key}/items/${key}-1/claim`, {
			session: 1,
		});
	}

	const { text } = await portal.getPage("/activity");

	const lanes = [...text.matchAll(/<div class="tl-who">(.*?)<\/div>/g)].map(
		([, head = ""]) =>
			[...head.matchAll(/href="([^"]*)"/g)].map(([, link]) => link),
	);
	assert.deepEqual(lanes, [
		["/projects/AP/sessions/1", "/projects/AP/items/AP-1"],
		["/projects/XY/sessions/1", "/projects/XY/items/XY-1"],
	]);
});

test("beside the heading: the sessions live, in how many projects, and the sub-agents running", () => {
	const subAgent = runOf({ subAgentId: "agent-1" });
	const page = pageOf(
		answerOf([
			projectOf({ sessions: [laneOf(), laneOf({ runs: [subAgent] })] }),
			projectOf({ key: "QQ", sessions: [] }),
			projectOf({ key: "XY", sessions: [laneOf({ runs: [subAgent] })] }),
		]),
	);

	assert.equal(
		headingOf(page),
		'Timeline <span class="count">3 sessions live in 2 projects, 2 sub-agents running</span>',
	);
});

test("the heading's words are in the singular for 1", () => {
	const page = pageOf(
		answerOf([
			projectOf({
				sessions: [laneOf({ runs: [runOf({ subAgentId: "agent-1" })] })],
			}),
		]),
	);

	assert.equal(
		headingOf(page),
		'Timeline <span class="count">1 session live in 1 project, 1 sub-agent running</span>',
	);
});

test("with projects and no live session the panel keeps its switches, spending, times and bars, and says no session live", () => {
	const page = pageOf(
		answerOf(
			[projectOf({ sessions: [] }), projectOf({ key: "XY", sessions: [] })],
			{ now: spendingOf(0.3), trace: [] },
		),
	);

	assert.equal(
		headingOf(page),
		'Timeline <span class="count">no session live</span>',
	);
	assert.match(page, /The last<span class="tl-windows">/);
	assert.match(
		page,
		/<span class="muted">All projects spend now<\/span> <strong>\$0\.30<\/strong>/,
	);
	assert.match(page, /class="tl-row tl-axis"/);
	assert.match(page, /class="tl-row sp-row"/);
	assert.equal(barsOf(page).length, 2);
});

test("the legend is under the last project's block only when the page has a lane", () => {
	const withLane = pageOf(answerOf([projectOf()]));
	const withoutLane = pageOf(answerOf([projectOf({ sessions: [] })]));

	assert.match(withLane, /<\/div>\n<\/div>\n<div class="tl-legend muted">/);
	assert.doesNotMatch(withoutLane, /class="tl-legend/);
});

test("the switches lead to this page with the minutes, and with the models when they are hidden", () => {
	const page = pageOf(answerOf([projectOf()]), {
		minutes: "5",
		modelsHidden: false,
	});

	assert.match(
		page,
		/<a href="\/activity\?minutes=2">2 min<\/a><strong>5 min<\/strong><a href="\/activity\?minutes=10">10 min<\/a>/,
	);
	assert.match(
		page,
		/<a href="\/activity\?minutes=5&amp;models=hidden">hidden<\/a>/,
	);
});

for (const minutes of ["7", "", "abc"]) {
	test(`the page asked with a minutes of "${minutes}" is of the last 2`, async () => {
		const portal = new Portal();
		await portal.post("/projects", { key: "AP", name: "Agents Portal" });
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });

		const { status, text } = await portal.getPage(
			`/activity?minutes=${minutes}`,
		);

		assert.equal(status, 200);
		assert.match(
			text,
			/The last<span class="tl-windows"><strong>2 min<\/strong>/,
		);
	});
}

test("the page asked with models hidden writes no run's model", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const { text } = await portal.getPage("/activity?minutes=5&models=hidden");

	assert.match(text, /<strong>5 min<\/strong>/);
	assert.match(
		text,
		/Models<span class="tl-windows"><a [^>]*>shown<\/a><strong>hidden<\/strong>/,
	);
});

test("the largest figure is of all projects, with its words under the pointer", () => {
	const page = pageOf(
		answerOf([projectOf()], {
			now: { costUsd: 1.5, outputTokens: 12_345, requests: 1_234 },
			trace: [],
		}),
	);

	const now = /<span class="sp-now" title="([^"]*)">(.*?)<\/span><\/div>/.exec(
		page,
	);
	assert.equal(
		now?.[1],
		"The estimated money and the output tokens of the 1,234 model requests made in the last 60 seconds, by every session of every project and its sub-agents.",
	);
	assert.match(
		now?.[2] ?? "",
		/^<span class="muted">All projects spend now<\/span> <strong>\$1\.50<\/strong> a minute .*<span class="sp-out">12,345<\/span>/,
	);
});

test("the figure at the right of the row spending names every project too", () => {
	const page = pageOf(
		answerOf([projectOf()], { now: spendingOf(0.5), trace: [] }),
	);

	assert.match(
		page,
		/<div class="tl-last sp-figure" title="[^"]*by every session of every project and its sub-agents\.">/,
	);
});

test("when nothing of the spending is known it reads All projects spend now: no data, muted", () => {
	const page = pageOf(
		answerOf([projectOf({ sessions: [], spending: undefined })]),
	);

	assert.match(
		page,
		/<span class="sp-now muted">All projects spend now: no data<\/span>/,
	);
});

test("a live session of any project that made a model request makes the spending known", () => {
	const page = pageOf(
		answerOf([
			projectOf({ sessions: [] }),
			projectOf({ key: "XY", sessions: [laneOf({ spending: spendingOf(0) })] }),
		]),
	);

	assert.match(page, /<span class="muted">All projects spend now<\/span>/);
});

test("a question that waits is written in plain words in its lane, and opens nothing", () => {
	const waiting = laneOf({
		questions: [
			{
				number: 330,
				text: "Is the scope agreed?",
				askedAt: "2026-12-04T11:55:00Z",
				state: "open",
			},
		],
	});

	const page = pageOf(answerOf([projectOf({ sessions: [waiting] })]));

	assert.match(
		page,
		/<span class="tl-waits">\? waits for your answer, for 5 min<\/span>/,
	);
	assert.doesNotMatch(page, /class="q-open"/);
});

test("the page has no Telegram switch and no question dialog", () => {
	const page = pageOf(answerOf([projectOf()]));

	assert.doesNotMatch(page, /telegram/i);
	assert.doesNotMatch(page, /<dialog/);
});

test("everything on the page is counted from the answer's time", () => {
	const page = pageOf({ ...answerOf([projectOf()]), asOf: AS_OF });

	assert.match(page, /<span class="tl-time" [^>]*>11:59:00<\/span>/);
});

test("a project with no live session left whose request is still in view shows its figure in its bar", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:10:30Z");
	await handOffSessionOfAP(portal);

	const { text } = await portal.getPage("/activity");

	assert.match(
		barsOf(text)[0] ?? "",
		/<span class="live muted">no live session<\/span><span class="sp-rate muted sp-none" [^>]*><strong>\$0\.00<\/strong> a minute<\/span>$/,
	);
});
