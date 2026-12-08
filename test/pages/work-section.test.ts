import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	FeedEntry,
	LiveSession,
	RunAnswer,
} from "../../src/pages/activity-answer.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import type {
	DoneTodayWorkItem,
	StartedWorkItem,
	WorkAnswer,
} from "../../src/pages/work-answer.ts";
import { WorkSection } from "../../src/pages/work-section.ts";
import { bodyRowsOf } from "./table-rows.ts";

// The section "Work" of the Activity page, made from answers written by hand.

const AS_OF = "2026-12-04T12:00:00Z";
const SLICE = { number: 15, title: "You see on Telegram" };
const EPIC = { number: 11, title: "Telegram" };

const NO_WORK: WorkAnswer = { started: [], doneToday: [], open: 0 };

const CLAIMED: FeedEntry = {
	at: "2026-12-04T11:57:00Z",
	what: "item-claimed",
	session: 19,
	item: "AP-56",
	itemTitle: "The title",
};

// AP-56, held by session 19 for 14 minutes, whose last entry is its claim.
function startedItem(changes: Partial<StartedWorkItem> = {}): StartedWorkItem {
	return {
		id: "AP-56",
		kind: "feature",
		title: "The title",
		heldBy: 19,
		heldSince: "2026-12-04T11:46:00Z",
		last: CLAIMED,
		...changes,
	};
}

function notHeld(id = "AP-57"): StartedWorkItem {
	const { heldBy: _heldBy, heldSince: _heldSince, ...rest } = startedItem();
	return { ...rest, id };
}

function doneItem(id: string, doneAt: string): DoneTodayWorkItem {
	return { id, kind: "task", title: `Done ${id}`, doneAt };
}

function liveSession(number: number, runs: readonly RunAnswer[]): LiveSession {
	return {
		session: { number, agent: "Claude Code", lastSignOfLife: AS_OF },
		runs,
	};
}

// A run that reported 36 seconds before the answer, unless changed.
function run(changes: Partial<RunAnswer> = {}): RunAnswer {
	return {
		startedAt: "2026-12-04T11:00:00Z",
		lastReportAt: "2026-12-04T11:59:24Z",
		usage: [],
		...changes,
	};
}

// A developer sub-agent that started 59 seconds before the answer and
// reported 7 seconds before it, unless changed.
function subAgentRun(changes: Partial<RunAnswer> = {}): RunAnswer {
	return run({
		subAgentId: "a1",
		subAgentType: "developer",
		startedAt: "2026-12-04T11:59:01Z",
		lastReportAt: "2026-12-04T11:59:53Z",
		...changes,
	});
}

function render(
	work: Partial<WorkAnswer>,
	sessions: readonly LiveSession[] = [],
): string {
	const section = new WorkSection(new TimeText("UTC", AS_OF), "AP");
	return section.render({ work: { ...NO_WORK, ...work }, sessions }).toString();
}

// The section with one work item under way, held by session 19 with the runs
// given.
function renderHeldWithRuns(runs: readonly RunAnswer[]): string {
	return render({ started: [startedItem()] }, [liveSession(19, runs)]);
}

// The cells of the first row of the table of the work items under way, each
// as its markup.
function firstRowCellsOf(section: string): string[] {
	const row = /<tbody><tr>([\s\S]*?)<\/tr>/.exec(section)?.[1] ?? "";
	return row
		.split("</td>")
		.filter((cell) => cell !== "")
		.map((cell) => `${cell}</td>`);
}

// The markup of the cell "At work on it now" of the first row.
function atWorkCellOf(section: string): string {
	return firstRowCellsOf(section)[2] ?? "";
}

// The markup of the cell "Last thing that happened" of a work item whose
// last entry is the one given.
function lastCellOf(last: FeedEntry): string {
	return firstRowCellsOf(render({ started: [startedItem({ last })] }))[3] ?? "";
}

// The heading

test("one work item under way and held reads its count in the heading", () => {
	const section = render({ started: [startedItem()] });

	assert.match(
		section,
		/^<section class="panel"><h2>Work <span class="count">1 under way, 1 of them held<\/span><\/h2>/,
	);
});

test("many under way, all held, count them all as held", () => {
	const started = [startedItem(), startedItem({ id: "AP-58", heldBy: 20 })];

	assert.match(render({ started }), /2 under way, 2 of them held/);
});

test("many under way, some held, count the held ones", () => {
	const started = [startedItem(), notHeld(), notHeld("AP-58")];

	assert.match(render({ started }), /3 under way, 1 of them held/);
});

test("one under way and not held reads 0 of them held", () => {
	assert.match(render({ started: [notHeld()] }), /1 under way, 0 of them held/);
});

test("many under way and none held reads 0 of them held", () => {
	const started = [notHeld(), notHeld("AP-58")];

	assert.match(render({ started }), /2 under way, 0 of them held/);
});

test("with none under way the heading has no count, and a line stands in place of the table", () => {
	const section = render({});

	assert.match(
		section,
		/^<section class="panel"><h2>Work<\/h2><div class="panel-body">\n<p class="muted">No work item is under way\.<\/p>\n/,
	);
	assert.doesNotMatch(section, /<th>Held by<\/th>/);
});

// A row

test("the table has its head and one row for each work item, in the answer's order", () => {
	const section = render({ started: [notHeld("AP-9"), startedItem()] });

	assert.match(
		section,
		/<thead><tr><th>Work item<\/th><th>Held by<\/th><th>At work on it now<\/th><th>Last thing that happened<\/th><\/tr><\/thead>/,
	);
	assert.deepEqual(
		bodyRowsOf(section).map(([first]) => first?.split(" ")[0]),
		["AP-9", "AP-56"],
	);
});

test("the first cell has the id in bold and linked, the kind as a mark and the title", () => {
	const section = render({ started: [startedItem()] });

	assert.match(
		section,
		/<tr><td><strong><a href="\/projects\/AP\/items\/AP-56">AP-56<\/a><\/strong> <span class="mark blue">feature<\/span> The title<\/td>/,
	);
});

test("the last thing that happened, a placing, has the title of the slice under the pointer", () => {
	const cell = lastCellOf({
		at: "2026-12-04T11:57:00Z",
		what: "item-placed",
		session: 19,
		item: "AP-56",
		itemTitle: "The title",
		slice: 15,
		sliceTitle: `"<Titled>"`,
	});

	assert.match(
		cell,
		/placed it in <a href="\/projects\/AP\/slices\/15" title="&quot;&lt;Titled&gt;&quot;">slice 15<\/a>/,
	);
});

test("the last thing that happened, a move between epics, has both titles under the pointer", () => {
	const cell = lastCellOf({
		at: "2026-12-04T11:57:00Z",
		what: "item-placed-in-epic",
		session: 19,
		item: "AP-56",
		itemTitle: "The title",
		epic: 11,
		epicTitle: "Telegram",
		from: 10,
		fromTitle: "Quality",
	});

	assert.match(
		cell,
		/moved it from <a href="\/projects\/AP\/epics\/10" title="Quality">epic 10<\/a> to <a href="\/projects\/AP\/epics\/11" title="Telegram">epic 11<\/a>/,
	);
});

test("a work item in a slice and an epic has both on a second line, the slice first", () => {
	const section = render({
		started: [startedItem({ slice: SLICE, epic: EPIC })],
	});

	assert.match(
		section,
		/The title<div class="said muted"><a href="\/projects\/AP\/slices\/15">slice 15<\/a>, You see on Telegram · <a href="\/projects\/AP\/epics\/11">epic 11<\/a>, Telegram<\/div><\/td>/,
	);
});

test("a work item in a slice alone has the slice alone on its second line", () => {
	const section = render({ started: [startedItem({ slice: SLICE })] });

	assert.match(
		section,
		/The title<div class="said muted"><a href="\/projects\/AP\/slices\/15">slice 15<\/a>, You see on Telegram<\/div><\/td>/,
	);
});

test("a work item in an epic alone has the epic alone on its second line", () => {
	const section = render({ started: [startedItem({ epic: EPIC })] });

	assert.match(
		section,
		/The title<div class="said muted"><a href="\/projects\/AP\/epics\/11">epic 11<\/a>, Telegram<\/div><\/td>/,
	);
});

test("a work item in neither has no second line", () => {
	const section = render({ started: [startedItem()] });

	assert.match(section, /The title<\/td>/);
});

test("the titles of the work item, its slice and its epic are escaped", () => {
	const section = render({
		started: [
			startedItem({
				title: 'A <b> "work item"',
				slice: { number: 15, title: 'A <i> "slice"' },
				epic: { number: 11, title: 'An <u> "epic"' },
			}),
		],
	});

	assert.match(
		section,
		/A &lt;b&gt; &quot;work item&quot;<div class="said muted"><a [^>]*>slice 15<\/a>, A &lt;i&gt; &quot;slice&quot; · <a [^>]*>epic 11<\/a>, An &lt;u&gt; &quot;epic&quot;<\/div>/,
	);
});

test("a held work item reads its session, linked to its page, and for how long", () => {
	const section = render({ started: [startedItem()] });

	assert.match(
		section,
		/<td class="who"><a href="\/projects\/AP\/sessions\/19">session 19<\/a><div class="said muted">for 14 min<\/div><\/td>/,
	);
});

test("a work item no session holds reads not held", () => {
	const section = render({ started: [notHeld()] });

	assert.match(
		section,
		/<td class="who"><span class="muted">not held<\/span><\/td>/,
	);
});

test("the row has no mark of a status", () => {
	const section = render({ started: [startedItem()] });

	assert.doesNotMatch(section, /mark amber">started/);
});

// At work on it now

test("the main agent alone reads main and when its last report came", () => {
	const section = renderHeldWithRuns([run()]);

	assert.equal(
		atWorkCellOf(section),
		'<td class="who"><div><span class="mark violet">main</span> last report 36 s ago</div></td>',
	);
});

test("a sub-agent reads its type, how long it has run and when its last report came", () => {
	const section = renderHeldWithRuns([run(), subAgentRun()]);

	assert.equal(
		atWorkCellOf(section),
		'<td class="who"><div><span class="mark violet">main</span> last report 36 s ago</div><div><span class="mark blue">developer</span> running for 59 s, last report 7 s ago</div></td>',
	);
});

for (const [type, colour] of [
	["developer", "blue"],
	["reviewer", "amber"],
	["tester", "green"],
	["Explore", "grey"],
	["general-purpose", "grey"],
]) {
	test(`a ${type} sub-agent has the mark ${colour}`, () => {
		const section = renderHeldWithRuns([subAgentRun({ subAgentType: type })]);

		assert.match(
			atWorkCellOf(section),
			new RegExp(`<div><span class="mark ${colour}">${type}</span> running`),
		);
	});
}

test("a sub-agent whose type is not known reads sub-agent, in grey", () => {
	const { subAgentType: _type, ...unknown } = subAgentRun();

	const section = renderHeldWithRuns([unknown]);

	assert.match(
		atWorkCellOf(section),
		/<div><span class="mark grey">sub-agent<\/span> running for 59 s/,
	);
});

test("a finished run of the same session is not listed", () => {
	const finished = subAgentRun({ finishedAt: "2026-12-04T11:59:55Z" });

	const section = renderHeldWithRuns([run(), finished]);

	assert.doesNotMatch(atWorkCellOf(section), /developer/);
});

test("a run of another session is not listed", () => {
	const section = render({ started: [startedItem()] }, [
		liveSession(19, [run()]),
		liveSession(20, [run(), subAgentRun()]),
	]);

	assert.doesNotMatch(atWorkCellOf(section), /developer/);
});

test("a main agent's run with no report reads no data", () => {
	const { lastReportAt: _last, ...silent } = run();

	const section = renderHeldWithRuns([silent]);

	assert.match(
		atWorkCellOf(section),
		/<div><span class="mark violet">main<\/span> no data<\/div>/,
	);
});

test("a sub-agent's run with no report reads its running time and no data", () => {
	const { lastReportAt: _last, ...silent } = subAgentRun();

	const section = renderHeldWithRuns([silent]);

	assert.match(
		atWorkCellOf(section),
		/developer<\/span> running for 59 s, no data<\/div>/,
	);
});

test("a sub-agent whose start is after the answer reads running for 0 s", () => {
	const early = subAgentRun({ startedAt: "2026-12-04T12:00:03Z" });

	const section = renderHeldWithRuns([early]);

	assert.match(atWorkCellOf(section), /running for 0 s, last report/);
});

const NONE_CELL = '<td class="who"><span class="muted">none</span></td>';

test("a work item that is not held has no run at work on it", () => {
	const section = render({ started: [notHeld()] }, [liveSession(19, [run()])]);

	assert.equal(atWorkCellOf(section), NONE_CELL);
});

test("a session with no runs has none at work", () => {
	assert.equal(atWorkCellOf(renderHeldWithRuns([])), NONE_CELL);
});

test("a session whose runs have all finished has none at work", () => {
	const finished = run({ finishedAt: "2026-12-04T11:59:00Z" });

	assert.equal(atWorkCellOf(renderHeldWithRuns([finished])), NONE_CELL);
});

test("a holder that is no live session has none at work", () => {
	const section = render({ started: [startedItem()] }, [
		liveSession(20, [run()]),
	]);

	assert.equal(atWorkCellOf(section), NONE_CELL);
});

// Last thing that happened

test("a claim by a session reads how long ago, who, its mark and the sentence without the work item", () => {
	assert.equal(
		lastCellOf(CLAIMED),
		'<td><span class="time">3 min ago</span> <span class="muted">·</span> <a href="/projects/AP/sessions/19">session 19</a> <span class="mark amber">claimed</span> claimed</td>',
	);
});

test("an entry with no session was made by an API caller", () => {
	const { session: _session, ...byApi } = CLAIMED;

	assert.match(
		lastCellOf(byApi),
		/<span class="muted">·<\/span> an API caller <span/,
	);
});

test("a note reads its sentence and its first words under it", () => {
	const note: FeedEntry = { ...CLAIMED, what: "note-added", text: "A remark." };

	assert.match(
		lastCellOf(note),
		/<span class="mark grey">change<\/span> added a note<div class="said">A remark\.<\/div><\/td>/,
	);
});

test("a fault reads who found it, whose work it counts against and its first words", () => {
	const fault: FeedEntry = {
		...CLAIMED,
		what: "finding-recorded",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "main",
	};

	assert.match(
		lastCellOf(fault),
		/<span class="mark red">finding<\/span> recorded a finding<div class="said"><span class="muted">found by reviewer, counts against main:<\/span> A held claim is not refused\.<\/div><\/td>/,
	);
});

test("a rejection reads its sentence and the first words of the finding", () => {
	const rejected: FeedEntry = {
		...CLAIMED,
		what: "finding-rejected",
		text: "Not real.",
		foundBy: "reviewer",
	};

	assert.match(
		lastCellOf(rejected),
		/rejected a finding<div class="said"><span class="muted">found by reviewer:<\/span> Not real\.<\/div>/,
	);
});

test("a withdrawal reads its sentence and the first words of the finding", () => {
	const withdrawn: FeedEntry = {
		...CLAIMED,
		what: "finding-withdrawn",
		text: "Not real.",
		foundBy: "reviewer",
	};

	assert.match(
		lastCellOf(withdrawn),
		/withdrew a finding<div class="said"><span class="muted">found by reviewer:<\/span> Not real\.<\/div>/,
	);
});

test("an edit reads what it changed", () => {
	const edited: FeedEntry = {
		...CLAIMED,
		what: "item-edited",
		changed: ["description"],
	};

	assert.match(
		lastCellOf(edited),
		/<span class="mark grey">change<\/span> changed the description<\/td>/,
	);
});

test("a placing in a slice reads as History writes it", () => {
	const placed: FeedEntry = {
		...CLAIMED,
		what: "item-placed",
		slice: 3,
		from: 2,
	};

	assert.match(
		lastCellOf(placed),
		/moved it from <a href="\/projects\/AP\/slices\/2">slice 2<\/a> to <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("a placing in an epic reads as History writes it", () => {
	const placed: FeedEntry = {
		...CLAIMED,
		what: "item-placed-in-epic",
		epic: 3,
	};

	assert.match(
		lastCellOf(placed),
		/placed it in <a href="\/projects\/AP\/epics\/3">epic 3<\/a><\/td>/,
	);
});

test("the last thing that happened has no place, for a work item in a slice too", () => {
	const last: FeedEntry = { ...CLAIMED, itemSlice: SLICE, itemEpic: EPIC };

	assert.match(lastCellOf(last), /claimed<\/span> claimed<\/td>/);
});

// Finished today

test("with none finished today there is no fold, and one line", () => {
	const section = render({});

	assert.match(
		section,
		/<p class="muted">No work item was finished today\.<\/p>/,
	);
	assert.doesNotMatch(section, /<details/);
});

test("one finished today is folded under 1 finished today, closed", () => {
	const section = render({
		doneToday: [doneItem("AP-105", "2026-12-04T11:07:55Z")],
	});

	assert.match(
		section,
		/<details id="finished-today">\n<summary>1 finished today<\/summary>\n<table>\n<thead><tr><th>Finished at<\/th><th>Work item<\/th><\/tr><\/thead>/,
	);
});

test("many finished today are counted, each a row in the answer's order", () => {
	const section = render({
		doneToday: [
			doneItem("AP-105", "2026-12-04T11:07:55Z"),
			doneItem("AP-20", "2026-12-04T10:58:44Z"),
			doneItem("AP-104", "2026-12-04T10:40:12Z"),
		],
	});

	assert.match(section, /<summary>3 finished today<\/summary>/);
	assert.deepEqual(
		bodyRowsOf(section).map(([time]) => time),
		["11:07:55", "10:58:44", "10:40:12"],
	);
});

test("a row finished today has its clock time and the work item, with its second line", () => {
	const section = render({
		doneToday: [
			{
				...doneItem("AP-105", "2026-12-04T11:07:55Z"),
				slice: SLICE,
				epic: EPIC,
			},
		],
	});

	assert.match(
		section,
		/<tr><td class="time">11:07:55<\/td><td><strong><a href="\/projects\/AP\/items\/AP-105">AP-105<\/a><\/strong> <span class="mark violet">task<\/span> Done AP-105<div class="said muted"><a href="\/projects\/AP\/slices\/15">slice 15<\/a>, You see on Telegram · <a href="\/projects\/AP\/epics\/11">epic 11<\/a>, Telegram<\/div><\/td><\/tr>/,
	);
});

// The open work

test("with no open work item the line says so, with no link", () => {
	assert.match(
		render({}),
		/<p class="muted">No work item is open\.<\/p>\n<\/div><\/section>$/,
	);
});

test("one open work item waits on the Project page", () => {
	assert.match(
		render({ open: 1 }),
		/<p><a href="\/projects\/AP">1 open work item<\/a> <span class="muted">waits on the Project page\.<\/span><\/p>\n<\/div><\/section>$/,
	);
});

test("many open work items wait on the Project page", () => {
	assert.match(
		render({ open: 26 }),
		/<p><a href="\/projects\/AP">26 open work items<\/a> <span class="muted">wait on the Project page\.<\/span><\/p>\n<\/div><\/section>$/,
	);
});

test("the parts come in order: the heading, the work under way, the finished today and the open work", () => {
	const section = render({
		started: [startedItem()],
		doneToday: [doneItem("AP-1", AS_OF)],
		open: 2,
	});

	const order = [
		"<h2>Work",
		"<th>Held by",
		'<details id="finished-today">',
		"2 open work items",
	];

	const places = order.map((part) => section.indexOf(part));
	assert.deepEqual(
		places,
		places.toSorted((one, other) => one - other),
	);
	assert.equal(places.includes(-1), false);
});

test("the first row's cells are the work item, who holds it, the runs and the last thing", () => {
	const cells = bodyRowsOf(renderHeldWithRuns([run()]))[0];

	assert.deepEqual(cells, [
		"AP-56 feature The title",
		"session 19for 14 min",
		"main last report 36 s ago",
		"3 min ago · session 19 claimed claimed",
	]);
});

test("a sub-agent at work again reads running for from its start again", () => {
	const again = subAgentRun({ startedAgainAt: "2026-12-04T11:59:30Z" });

	const section = renderHeldWithRuns([again]);

	assert.match(atWorkCellOf(section), /running for 30 s, last report/);
});
