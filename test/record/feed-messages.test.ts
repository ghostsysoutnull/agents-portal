import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import { FEED_LENGTH, type FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-12T12:00:00Z");
const api: Actor = { kind: "api" };

const TEXT = "The page is ready.\nLook at it under Help.";

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP with the task AP-1, and its sessions 1 and 2, all at noon.
// Session 2 holds AP-1.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: "AP-1", session: 2 });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function tell(record: Setup, session: number, text = TEXT): void {
	record.messages.tell({ project: "AP", session, text });
}

// The feed's message entries, newest first, with their times as text.
function messageEntriesOf(record: Setup): object[] {
	return record.activityFeed
		.getOf("AP")
		.filter(({ what }) => what === "message-sent")
		.map((entry: FeedEntry) => ({ ...entry, at: entry.at.toString() }));
}

test("a message is in the feed with its session, its number and its whole text", () => {
	const record = recordWithSessions();
	record.atMinute(3);

	tell(record, 1);

	assert.deepEqual(messageEntriesOf(record), [
		{
			at: "2026-12-12T12:03:00Z",
			what: "message-sent",
			session: 1,
			messageNumber: 1,
			text: TEXT,
		},
	]);
});

test("a message of a session that holds a work item has the work item and its title now", () => {
	const record = recordWithSessions();
	tell(record, 2);

	record.workItems.edit({ item: "AP-1", title: "A new title" }, api);

	assert.deepEqual(messageEntriesOf(record), [
		{
			at: "2026-12-12T12:00:00Z",
			what: "message-sent",
			session: 2,
			messageNumber: 1,
			item: "AP-1",
			text: TEXT,
			itemTitle: "A new title",
		},
	]);
});

test("a message is not the last thing that happened to its work item", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	tell(record, 2);

	const last = record.activityFeed.getLastOf("AP", ["AP-1"]).get("AP-1");
	assert.equal(last?.what, "item-claimed");
});

test("messages take room among the feed's entries, as every entry does", () => {
	const record = recordWithSessions();
	record.atMinute(1);

	for (let told = 0; told < FEED_LENGTH; told++) {
		tell(record, 1);
	}

	const feed = record.activityFeed.getOf("AP");
	assert.equal(feed.length, FEED_LENGTH);
	assert.ok(feed.every(({ what }) => what === "message-sent"));
});

test("the timeline's row of what happened leaves a message out", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	tell(record, 2);

	const sessions = record.timeline.getOf("AP", 2).sessions;

	const happened = sessions.flatMap(({ happened }) =>
		happened.map(({ what }) => what),
	);
	assert.deepEqual(happened, [
		"session-took-lead",
		"session-took-lead",
		"item-claimed",
	]);
});

test("a message is not the human speaking to its session", () => {
	const record = recordWithSessions();
	record.atMinute(4);

	tell(record, 1);

	assert.equal(
		record.humanSpokeTimes.getOf("AP").get(1)?.toString(),
		noon.toString(),
	);
});
