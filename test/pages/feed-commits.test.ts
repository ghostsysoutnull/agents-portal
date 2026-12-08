import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityAnswer,
	ActivityEntry,
	CommitRecordedEntry,
	FeedEntry,
	PushRecordedEntry,
} from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import {
	main,
	originMain,
	sendState,
	stateCommit,
} from "../api/repository-states.ts";
import { bodyRowsOf } from "./table-rows.ts";
import { activityViewWithoutTimeline } from "./timeline-fixtures.ts";

const at = "2026-12-04T12:00:00Z";

function feedOf(feed: readonly ActivityEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The rows of the feed's body, each as it reads without its markup, its
// cells apart.
function rowsOf(feed: readonly ActivityEntry[]): string[] {
	return bodyRowsOf(feedOf(feed)).map((cells) => cells.join(" | "));
}

function rowOf(entry: ActivityEntry): string {
	return rowsOf([entry])[0] ?? "";
}

const commit: CommitRecordedEntry = {
	at,
	what: "commit-recorded",
	commit: "7aa737f0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2",
	message: "AP-7: the head",
	author: "Ada Lovelace",
	branch: { name: "main" },
	session: 14,
};

const push: PushRecordedEntry = {
	at,
	what: "push-recorded",
	count: 3,
	branches: [{ name: "main", remote: "origin" }],
};

const claimed: FeedEntry = {
	at,
	session: 1,
	what: "item-claimed",
	item: "AP-7",
	itemTitle: "Commits recorded",
};

test("the feed's column of who did it is headed Who", () => {
	assert.match(
		feedOf([commit]),
		/<thead><tr><th>Time<\/th><th>Who<\/th><th>What happened<\/th><\/tr><\/thead>/,
	);
});

test("a line from before with a session reads its who as session and its number", () => {
	assert.equal(
		rowOf({ ...claimed, session: 14 }).split(" | ")[1],
		"session 14",
	);
});

test("a line from before with no session reads an API caller", () => {
	const { session: _, ...byApiCaller } = claimed;

	assert.equal(rowOf(byApiCaller).split(" | ")[1], "an API caller");
});

test("a commit's line with a session reads its who as that session", () => {
	assert.equal(
		rowOf(commit),
		"12:00:00 | session 14 | commit committed 7aa737f on main: AP-7: the head",
	);
});

test("a commit's line with no session reads its author as its who", () => {
	const { session: _, ...withNoSession } = commit;

	assert.equal(rowOf(withNoSession).split(" | ")[1], "Ada Lovelace");
});

test("a commit's line stands at the entry's time", () => {
	const line = rowOf({ ...commit, at: "2026-12-04T09:41:07Z" });

	assert.equal(line.split(" | ")[0], "09:41:07");
});

test("a commit's line starts with the violet mark commit", () => {
	assert.match(
		feedOf([commit]),
		/<td><span class="mark violet">commit<\/span> committed/,
	);
});

test("a commit's short id and its message with no work items are no links", () => {
	// The session that made the commit is linked, as everywhere.
	assert.doesNotMatch(
		feedOf([commit]).replace(
			/<a href="\/projects\/AP\/sessions\/\d+">[^<]*<\/a>/g,
			"",
		),
		/<a /,
	);
});

test("a commit's message is shown as text, an id and a < in it as they are", () => {
	const feed = feedOf([{ ...commit, message: "<b> AP-1 fixed" }]);

	assert.match(feed, /committed 7aa737f on main: &lt;b&gt; AP-1 fixed<\/td>/);
});

test("a commit on a remote's branch has its remote and a slash before the name", () => {
	const line = rowOf({ ...commit, branch: { name: "main", remote: "origin" } });

	assert.match(line, /committed 7aa737f on origin\/main: AP-7: the head$/);
});

test("a commit with no branch leaves the branch out", () => {
	const { branch: _, ...onNoBranch } = commit;

	assert.match(rowOf(onNoBranch), /commit committed 7aa737f: AP-7: the head$/);
});

test("a commit with an empty message leaves the colon out", () => {
	assert.match(
		rowOf({ ...commit, message: "" }),
		/commit committed 7aa737f on main$/,
	);
});

test("a commit that names no work item ends with the mark, muted", () => {
	const feed = feedOf([{ ...commit, namesNoWorkItem: true }]);

	assert.match(
		feed,
		/committed 7aa737f on main: AP-7: the head <span class="muted">\(names no work item\)<\/span><\/td>/,
	);
});

test("a commit with an empty message that names no work item reads the mark after the branch", () => {
	const line = rowOf({ ...commit, message: "", namesNoWorkItem: true });

	assert.match(
		line,
		/commit committed 7aa737f on main \(names no work item\)$/,
	);
});

test("the commits that arrived pushed read their count, with no who, under the mark commit", () => {
	assert.equal(
		rowOf({ at, what: "commits-arrived-pushed", count: 61 }),
		"12:00:00 |  | commit 61 commits arrived that were already pushed",
	);
});

test("one commit that arrived pushed reads in the singular", () => {
	assert.match(
		rowOf({ at, what: "commits-arrived-pushed", count: 1 }),
		/ 1 commit arrived that was already pushed$/,
	);
});

test("the commits that arrived pushed have the violet mark commit", () => {
	assert.match(
		feedOf([{ at, what: "commits-arrived-pushed", count: 1 }]),
		/<td class="who"><\/td><td><span class="mark violet">commit<\/span> 1 commit/,
	);
});

test("a push reads its count and its branch, with no who, under the violet mark push", () => {
	assert.equal(
		rowOf(push),
		"12:00:00 |  | push 3 commits were pushed to origin/main",
	);
	assert.match(
		feedOf([push]),
		/<td class="who"><\/td><td><span class="mark violet">push<\/span> 3 commits/,
	);
});

test("a push of one commit reads in the singular", () => {
	assert.match(
		rowOf({ ...push, count: 1 }),
		/ 1 commit was pushed to origin\/main$/,
	);
});

test("a push to two branches names both, joined by and", () => {
	const branches = [
		{ name: "main", remote: "origin" },
		{ name: "next", remote: "origin" },
	];

	assert.match(
		rowOf({ ...push, branches }),
		/ 3 commits were pushed to origin\/main and origin\/next$/,
	);
});

test("a push to three branches names them with commas and a last and", () => {
	const branches = [
		{ name: "a", remote: "origin" },
		{ name: "b", remote: "origin" },
		{ name: "c", remote: "origin" },
	];

	assert.match(
		rowOf({ ...push, count: 1, branches }),
		/ 1 commit was pushed to origin\/a, origin\/b and origin\/c$/,
	);
});

test("a commit, a push and commits that arrived pushed between two lines of one work item are a row each, and both lines name their work item", () => {
	const rows = rowsOf([
		claimed,
		commit,
		push,
		{ at, what: "commits-arrived-pushed", count: 2 },
		claimed,
	]);

	assert.equal(rows.length, 5);
	assert.equal(rows[0], rows[4]);
	assert.match(rows[0] ?? "", /claimed AP-7 \(Commits recorded\)$/);
});

test("the Activity page shows each entry of the feed it is answered", () => {
	const feed = Array.from({ length: 50 }, (_, index) =>
		index % 2 === 0 ? commit : push,
	);
	const answer: ActivityAnswer = {
		asOf: at,
		telegram: { connected: false, on: false },
		sessions: [],
		deadSessions: [],
		feed,
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
	};

	const page = activityViewWithoutTimeline(
		{ key: "AP", name: "Agents Portal" },
		answer,
		"UTC",
	)
		.render()
		.toString();

	assert.equal(
		page.match(/<tr class="strip-[a-z]+"><td class="time">/g)?.length,
		50,
	);
});

const pushedFirst = "a".repeat(40);
const bySession = "b".repeat(40);
const namingNone = "c".repeat(40);

// The project AP with its task AP-1 claimed by session 1, and two states of
// its repository: the first brings a commit that arrived pushed, then on main
// a commit of AP-1 and one that names no work item; the second pushes both.
async function portalWithCommitsAndAPush(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await sendState(
		portal,
		[
			stateCommit(pushedFirst, [], { message: "AP-1: the start" }),
			stateCommit(bySession, [pushedFirst], { message: "AP-1: a change" }),
			stateCommit(namingNone, [bySession], { message: "Tidy the docs" }),
		],
		[main(namingNone), originMain(pushedFirst)],
	);
	await sendState(portal, [], [main(namingNone), originMain(namingNone)]);
	return portal;
}

// The rows of the Activity page's feed as the portal gives it.
async function feedRowsOfPortal(): Promise<string[]> {
	const portal = await portalWithCommitsAndAPush();
	const { text } = await portal.getPage("/projects/AP/activity");
	const rows =
		text.match(/<tr class="strip-[a-z]+"><td class="time">.*<\/tr>/g) ?? [];
	return rows.map(
		(row) => bodyRowsOf(`<tbody>${row}</tbody>`)[0]?.join(" | ") ?? "",
	);
}

test("the page reads the commits that arrived pushed from what the activity address answers", async () => {
	const rows = await feedRowsOfPortal();

	assert.ok(
		rows.includes(
			"12:00:00 |  | commit 1 commit arrived that was already pushed",
		),
		rows.join("\n"),
	);
});

test("the page reads a commit made by a session from what the activity address answers", async () => {
	const rows = await feedRowsOfPortal();

	assert.ok(
		rows.includes(
			"12:00:00 | session 1 | commit committed bbbbbbb on main: AP-1: a change",
		),
		rows.join("\n"),
	);
});

test("the page reads a commit that names no work item from what the activity address answers", async () => {
	const rows = await feedRowsOfPortal();

	assert.ok(
		rows.includes(
			"12:00:00 | Ada Lovelace | commit committed ccccccc on main: Tidy the docs (names no work item)",
		),
		rows.join("\n"),
	);
});

test("the page reads a push from what the activity address answers", async () => {
	const rows = await feedRowsOfPortal();

	assert.ok(
		rows.includes("12:00:00 |  | push 2 commits were pushed to origin/main"),
		rows.join("\n"),
	);
});

// The message of a commit's line as markup, after "on main: ".
function messageOf(message: string, items?: readonly string[]): string {
	const entry = items === undefined ? commit : { ...commit, items };
	const feed = feedOf([{ ...entry, message }]);
	return /on main: (.*)<\/td><\/tr>/.exec(feed)?.[1] ?? "";
}

const linkOf = (item: string) =>
	`<a href="/projects/AP/items/${item}">${item}</a>`;

test("a commit's line links the work item its message names, with no title", () => {
	assert.equal(
		messageOf("AP-7: the head", ["AP-7"]),
		`${linkOf("AP-7")}: the head`,
	);
});

test("a commit's line links each of two work items where it stands", () => {
	assert.equal(
		messageOf("AP-7 and AP-12: two heads", ["AP-12", "AP-7"]),
		`${linkOf("AP-7")} and ${linkOf("AP-12")}: two heads`,
	);
});

test("an id that stands twice in a commit's line is linked twice", () => {
	assert.equal(
		messageOf("AP-7: undo AP-7", ["AP-7"]),
		`${linkOf("AP-7")}: undo ${linkOf("AP-7")}`,
	);
});

test("an id of the work items that the commit's line does not have gets no link", () => {
	assert.equal(messageOf("The head", ["AP-7"]), "The head");
});

test("AP-9 among the work items does not link AP-90 in the commit's line", () => {
	assert.equal(messageOf("AP-90: the head", ["AP-9"]), "AP-90: the head");
});

test("an id in the commit's line that is not among its work items stays text", () => {
	assert.equal(
		messageOf("AP-7 and AP-8: the head", ["AP-7"]),
		`${linkOf("AP-7")} and AP-8: the head`,
	);
});

test("a commit's line with no work items has its message as text", () => {
	assert.equal(messageOf("AP-7: the head"), "AP-7: the head");
});

test("a commit with an empty message and work items leaves the colon out", () => {
	assert.match(
		rowOf({ ...commit, message: "", items: ["AP-7"] }),
		/commit committed 7aa737f on main$/,
	);
});

const EDGES: ReadonlyArray<readonly [string, string]> = [
	["XAP-7 done", "XAP-7 done"],
	["1AP-7 done", "1AP-7 done"],
	["-AP-7 done", "-AP-7 done"],
	["AP-7a done", "AP-7a done"],
	["AP-70 done", "AP-70 done"],
	["(AP-7) done", `(${linkOf("AP-7")}) done`],
	["AP-7- done", `${linkOf("AP-7")}- done`],
	["AP-7, done", `${linkOf("AP-7")}, done`],
];

for (const [message, linked] of EDGES) {
	test(`the commit's line "${message}" with AP-7 among its work items reads "${linked}"`, () => {
		assert.equal(messageOf(message, ["AP-7"]), linked);
	});
}

test("a < in a commit's message is escaped beside a link", () => {
	assert.equal(messageOf("<b> AP-7", ["AP-7"]), `&lt;b&gt; ${linkOf("AP-7")}`);
});
