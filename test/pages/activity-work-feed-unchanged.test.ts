import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityEntry,
	LiveSession,
} from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import type {
	StartedWorkItem,
	WorkAnswer,
} from "../../src/pages/work-answer.ts";
import { WorkSection } from "../../src/pages/work-section.ts";
import { AS_OF } from "./timeline-fixtures.ts";

// A project's own Activity page reads its panels "Work" and "Feed" byte for
// byte as it did before the page of all projects wrote their cells too. The
// markup below is what the page wrote then, for the answers below: AP-56 in
// a slice, held by session 19, which waits on question 4 and has its main
// agent, a developer that started again and a sub-agent that finished; AP-57,
// which no session holds; and three lines of the feed.
const SLICE = { number: 15, title: "You see <on> Telegram" };

const CLAIMED: ActivityEntry = {
	at: "2026-12-04T11:57:00Z",
	what: "item-claimed",
	session: 19,
	sessionName: "the work",
	item: "AP-56",
	itemTitle: "The title",
	itemSlice: SLICE,
};

const HELD: StartedWorkItem = {
	id: "AP-56",
	kind: "feature",
	title: "The title",
	slice: SLICE,
	heldBy: 19,
	heldByName: "the work",
	heldSince: "2026-12-04T11:46:00Z",
	question: { number: 4, askedAt: "2026-12-04T11:57:00Z" },
	last: CLAIMED,
};

const NOT_HELD: StartedWorkItem = {
	id: "AP-57",
	kind: "defect",
	title: "Not held",
	last: {
		at: "2026-12-04T10:00:00Z",
		what: "item-claimed",
		session: 3,
		item: "AP-57",
	},
};

const WORK: WorkAnswer = {
	started: [HELD, NOT_HELD],
	doneToday: [
		{
			id: "AP-50",
			kind: "task",
			title: "Done",
			doneAt: "2026-12-04T09:00:00Z",
		},
	],
	open: 3,
};

const SESSIONS: readonly LiveSession[] = [
	{
		session: { number: 19, agent: "Claude Code", lastSignOfLife: AS_OF },
		runs: [
			{
				startedAt: "2026-12-04T11:00:00Z",
				lastReportAt: "2026-12-04T11:59:24Z",
				usage: [],
			},
			{
				subAgentId: "a1",
				subAgentType: "developer",
				startedAt: "2026-12-04T11:00:00Z",
				startedAgainAt: "2026-12-04T11:58:00Z",
				usage: [],
			},
			{
				subAgentId: "a2",
				startedAt: "2026-12-04T11:10:00Z",
				finishedAt: "2026-12-04T11:20:00Z",
				usage: [],
			},
		],
	},
];

const FEED: readonly ActivityEntry[] = [
	{
		at: "2026-12-04T11:59:00Z",
		what: "note-added",
		session: 19,
		sessionName: "the work",
		item: "AP-56",
		itemTitle: "The title",
		itemSlice: SLICE,
		text: "A note\nwith more",
	},
	CLAIMED,
	{ at: "2026-12-04T11:00:00Z", what: "session-took-lead", session: 19 },
];

const times = new TimeText("UTC", AS_OF);

test("a project's panel Work reads as before, byte for byte", () => {
	const section = new WorkSection(times, "AP");

	const panel = section.render({ work: WORK, sessions: SESSIONS }).toString();

	assert.equal(
		panel,
		'<section class="panel"><h2>Work <span class="count">2 under way, 1 of them held</span></h2><div class="panel-body">\n<table>\n<thead><tr><th>Work item</th><th>Held by</th><th>At work on it now</th><th>Last thing that happened</th></tr></thead>\n<tbody><tr><td><strong><a href="/projects/AP/items/AP-56">AP-56</a></strong> <span class="mark blue">feature</span> The title<div class="said muted"><a href="/projects/AP/slices/15">slice 15</a>, You see &lt;on&gt; Telegram</div></td><td class="who"><a class="s-link" href="/projects/AP/sessions/19"><span class="s-num">session 19</span> <span class="s-name">the work</span></a><div class="said muted">for 14 min</div><div class="said"><button type="button" class="q-open" data-question="4" title="Open question 4 and answer it">waits for you for 3 min</button></div></td><td class="who"><div><span class="mark violet">main</span> last report 36 s ago</div><div><span class="mark blue">developer</span> running for 2 min, no data</div></td><td><span class="time">3 min ago</span> <span class="muted">·</span> <a class="s-link" href="/projects/AP/sessions/19"><span class="s-num">session 19</span> <span class="s-name">the work</span></a> <span class="mark amber">claimed</span> claimed</td></tr>\n<tr><td><strong><a href="/projects/AP/items/AP-57">AP-57</a></strong> <span class="mark red">defect</span> Not held</td><td class="who"><span class="muted">not held</span></td><td class="who"><span class="muted">none</span></td><td><span class="time">2 h 0 min ago</span> <span class="muted">·</span> <a href="/projects/AP/sessions/3">session 3</a> <span class="mark amber">claimed</span> claimed</td></tr>\n</tbody>\n</table>\n<details id="finished-today">\n<summary>1 finished today</summary>\n<table>\n<thead><tr><th>Finished at</th><th>Work item</th></tr></thead>\n<tbody><tr><td class="time">09:00:00</td><td><strong><a href="/projects/AP/items/AP-50">AP-50</a></strong> <span class="mark violet">task</span> Done</td></tr>\n</tbody>\n</table>\n</details>\n<p><a href="/projects/AP">3 open work items</a> <span class="muted">wait on the Project page.</span></p>\n</div></section>',
	);
});

test("a project's panel Feed reads as before, byte for byte", () => {
	const panel = new FeedSection(times, "AP").render(FEED).toString();

	assert.equal(
		panel,
		'<section class="panel"><h2>Feed</h2><div class="panel-body">\n<table class="feed">\n<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>\n<tbody><tr class="strip-grey"><td class="time">11:59:00</td><td class="who"><a class="s-link" href="/projects/AP/sessions/19"><span class="s-num">session 19</span> <span class="s-name">the work</span></a></td><td><span class="mark grey">change</span> added a note to <a href="/projects/AP/items/AP-56">AP-56</a> <span class="muted">(The title)</span><span class="where"> <span class="muted">·</span> <a href="/projects/AP/slices/15" title="You see &lt;on&gt; Telegram">slice 15</a></span><div class="said">A note</div></td></tr>\n<tr class="strip-amber"><td class="time">11:57:00</td><td class="who"><a class="s-link" href="/projects/AP/sessions/19"><span class="s-num">session 19</span> <span class="s-name">the work</span></a></td><td><span class="mark amber">claimed</span> claimed <a href="/projects/AP/items/AP-56">AP-56</a> <span class="muted">(The title)</span><span class="where"> <span class="muted">·</span> <a href="/projects/AP/slices/15" title="You see &lt;on&gt; Telegram">slice 15</a></span></td></tr>\n<tr class="strip-grey"><td class="time">11:00:00</td><td class="who"><a href="/projects/AP/sessions/19">session 19</a></td><td><span class="mark grey">session</span> took the lead</td></tr>\n</tbody>\n</table>\n</div></section>',
	);
});
