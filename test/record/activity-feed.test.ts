import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP, created at noon, with nothing in it.
function emptyRecord(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function task(title = "A task") {
	return { project: "AP", kind: "task", title, description: "" } as const;
}

function slice(title = "You see it") {
	return { project: "AP", title, description: "" } as const;
}

function epic(title = "Quality") {
	return { project: "AP", title, description: "" } as const;
}

// The project AP with the task AP-1, created at noon by an API caller, and the
// session 1, opened at minute 1 by the Claude Code session FIRST.
function recordWithSession(): Setup {
	const record = emptyRecord();
	record.workItems.create(task(), api);
	record.atMinute(1);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	return record;
}

// A model request that ended so many minutes after noon and took 30 seconds.
function modelRequest(minute: number, more: object = {}): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: minute }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: 30_000,
		...more,
	};
}

function toolRun(minute: number): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: minute }),
		tool: "Bash",
		durationMs: 12_000,
		inputBytes: 64,
		resultBytes: 11,
	};
}

function subAgentFinished(minute: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: minute }),
		...EXPLORE,
		model: "claude-haiku-5-5",
	};
}

function handoffBy(session: number, done = "What was done.") {
	return {
		project: "AP",
		session,
		done,
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

// An entry as a test reads it: its times as text.
function readable(entry: FeedEntry | undefined) {
	if (entry === undefined) {
		return undefined;
	}
	const { startedAt } = entry;
	const start = startedAt === undefined ? {} : { startedAt: `${startedAt}` };
	return { ...entry, at: entry.at.toString(), ...start };
}

// What the feed lists, newest first.
function whatIn({ activityFeed }: Setup): string[] {
	return activityFeed.getOf("AP").map((entry) => entry.what);
}

test("a project with nothing in it has an empty feed", () => {
	const record = emptyRecord();

	assert.deepEqual(record.activityFeed.getOf("AP"), []);
});

test("a session that takes the lead is listed", () => {
	const record = emptyRecord();
	record.atMinute(1);

	record.sessions.open({ project: "AP", agent: "Claude Code" });

	assert.deepEqual(record.activityFeed.getOf("AP").map(readable), [
		{ at: "2026-12-04T12:01:00Z", what: "session-took-lead", session: 1 },
	]);
});

test("a work item created by an API caller is listed with no session", () => {
	const record = emptyRecord();

	record.workItems.create(task(), api);

	assert.deepEqual(record.activityFeed.getOf("AP").map(readable), [
		{
			at: "2026-12-04T12:00:00Z",
			what: "item-created",
			item: "AP-1",
			itemTitle: "A task",
		},
	]);
});

test("a work item created by a session is listed with its session", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.workItems.create(task("Another task"), sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "item-created",
		session: 1,
		item: "AP-2",
		itemTitle: "Another task",
	});
});

test("a defect that is filed is listed as a defect", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.workItems.create({ ...task("A fault"), kind: "defect" }, sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "defect-filed",
		session: 1,
		item: "AP-2",
		itemTitle: "A fault",
	});
});

test("a claim is listed", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "item-claimed",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
	});
});

test("a finish is listed", () => {
	const record = recordWithSession();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(3);

	record.claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:03:00Z",
		what: "item-finished",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
	});
});

test("a note is listed with its whole text, and nothing of it is trimmed", () => {
	const record = recordWithSession();
	record.atMinute(2);
	const text = "  A remark. \n\nMore: a path.\n";

	record.notes.add({ item: "AP-1", text }, sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "note-added",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text,
	});
});

// A fault on AP-1 that a reviewer found in a developer's work.
function fault() {
	return {
		item: "AP-1",
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	};
}

test("a fault that is recorded is listed with its text, who found it and whose work it was in", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.findings.record(fault(), sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-recorded",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

test("a finding recorded by an API caller is listed with no session", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.findings.record(fault(), api);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-recorded",
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

test("a finding recorded as rejected is one entry, as rejected", () => {
	const record = recordWithSession();
	const before = whatIn(record);
	record.atMinute(2);

	record.findings.record(
		{ item: "AP-1", foundBy: "reviewer", rejected: true, text: "Not real." },
		sessionOne,
	);

	assert.deepEqual(whatIn(record), ["finding-rejected", ...before]);
	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-rejected",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "Not real.",
		foundBy: "reviewer",
	});
});

test("a fault that is rejected later is listed again, as rejected", () => {
	const record = recordWithSession();
	record.findings.record(fault(), sessionOne);
	record.atMinute(4);

	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	const [rejected, recorded] = record.activityFeed.getOf("AP").map(readable);
	assert.deepEqual(
		[rejected, recorded?.what],
		[
			{
				at: "2026-12-04T12:04:00Z",
				what: "finding-rejected",
				session: 1,
				item: "AP-1",
				itemTitle: "A task",
				text: "A held claim is not refused.",
				foundBy: "reviewer",
			},
			"finding-recorded",
		],
	);
});

test("a fault's own entry keeps whose work it was in after the fault is rejected", () => {
	const record = recordWithSession();
	record.atMinute(2);
	record.findings.record(fault(), sessionOne);
	record.atMinute(4);

	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[1]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-recorded",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

test("a fault's own entry keeps whose work it was in after the fault is withdrawn", () => {
	const record = recordWithSession();
	record.atMinute(2);
	record.findings.record(fault(), sessionOne);
	record.atMinute(4);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[1]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-recorded",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

// The text of the finding that the newest entry of the feed is about.
function newestTextIn(record: Setup) {
	const [newest] = record.activityFeed.getOf("AP");
	return { what: newest?.what, item: newest?.item, text: newest?.text };
}

test("a rejection has the text of the finding with its number, not of the first", () => {
	const record = recordWithSession();
	record.findings.record(fault(), sessionOne);
	record.findings.record({ ...fault(), text: "The second fault." }, sessionOne);
	record.atMinute(4);

	record.findings.reject({ item: "AP-1", number: 2 }, sessionOne);

	assert.deepEqual(newestTextIn(record), {
		what: "finding-rejected",
		item: "AP-1",
		text: "The second fault.",
	});
});

test("a withdrawal has the text of the finding with its number, not of the last", () => {
	const record = recordWithSession();
	record.findings.record(fault(), sessionOne);
	record.findings.record({ ...fault(), text: "The second fault." }, sessionOne);
	record.atMinute(4);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(newestTextIn(record), {
		what: "finding-withdrawn",
		item: "AP-1",
		text: "A held claim is not refused.",
	});
});

// The record with a second task, AP-2, and a finding 1 on each of the two.
function recordWithTwoFirstFindings(): Setup {
	const record = recordWithSession();
	record.workItems.create(task("Another task"), api);
	record.findings.record(fault(), sessionOne);
	record.findings.record(
		{ ...fault(), item: "AP-2", text: "A fault of the second task." },
		sessionOne,
	);
	record.atMinute(4);
	return record;
}

test("a rejection of finding 1 of a second work item has that work item's text", () => {
	const record = recordWithTwoFirstFindings();

	record.findings.reject({ item: "AP-2", number: 1 }, sessionOne);

	assert.deepEqual(newestTextIn(record), {
		what: "finding-rejected",
		item: "AP-2",
		text: "A fault of the second task.",
	});
});

test("a withdrawal of finding 1 of the first work item has that work item's text", () => {
	const record = recordWithTwoFirstFindings();

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(newestTextIn(record), {
		what: "finding-withdrawn",
		item: "AP-1",
		text: "A held claim is not refused.",
	});
});

test("a finding that is rejected and then withdrawn keeps its text in both entries", () => {
	const record = recordWithSession();
	record.findings.record(fault(), sessionOne);
	record.atMinute(4);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);
	record.atMinute(5);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	const [withdrawn, rejected] = record.activityFeed.getOf("AP").map(readable);
	const finding = {
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
	};
	assert.deepEqual(
		[withdrawn, rejected],
		[
			{ at: "2026-12-04T12:05:00Z", what: "finding-withdrawn", ...finding },
			{ at: "2026-12-04T12:04:00Z", what: "finding-rejected", ...finding },
		],
	);
});

test("a fault recorded with the ids of two runs has neither id in its entry", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.findings.record(
		{
			...fault(),
			foundByRun: "run-of-reviewer",
			countsAgainstRun: "run-of-developer",
		},
		sessionOne,
	);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "finding-recorded",
		session: 1,
		item: "AP-1",
		itemTitle: "A task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

test("a finding that is withdrawn is listed, and stays listed as recorded", () => {
	const record = recordWithSession();
	record.findings.record(fault(), sessionOne);
	record.atMinute(4);

	record.findings.withdraw({ item: "AP-1", number: 1 }, api);

	const [withdrawn, recorded] = record.activityFeed.getOf("AP").map(readable);
	assert.deepEqual(
		[withdrawn, recorded?.what],
		[
			{
				at: "2026-12-04T12:04:00Z",
				what: "finding-withdrawn",
				item: "AP-1",
				itemTitle: "A task",
				text: "A held claim is not refused.",
				foundBy: "reviewer",
			},
			"finding-recorded",
		],
	);
});

test("a defect's cause is listed with the work item that caused it", () => {
	const record = recordWithSession();
	const defect = record.claims.beginOnNewItem(
		{ ...task("A fault"), kind: "defect" },
		1,
	);
	record.atMinute(3);

	record.claims.finish({ item: defect, session: 1, cause: "AP-1" });

	const causes = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "cause-recorded");
	assert.deepEqual(causes.map(readable), [
		{
			at: "2026-12-04T12:03:00Z",
			what: "cause-recorded",
			session: 1,
			item: defect,
			itemTitle: "A fault",
			cause: "AP-1",
			causeTitle: "A task",
		},
	]);
});

test("a handoff is listed with the whole of what it says was done", () => {
	const record = recordWithSession();
	record.atMinute(4);
	const done = "- One thing is done.\n- Another thing is done. \n";

	record.handoffs.record(handoffBy(1, done));

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:04:00Z",
		what: "session-handed-off",
		session: 1,
		done,
	});
});

test("a slice that is created is listed with its number", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.slices.create(slice(), sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "slice-created",
		session: 1,
		slice: 1,
		sliceTitle: "You see it",
	});
});

test("a slice created by an API caller is listed with no session", () => {
	const record = emptyRecord();

	record.slices.create(slice(), api);

	assert.deepEqual(record.activityFeed.getOf("AP").map(readable), [
		{
			at: "2026-12-04T12:00:00Z",
			what: "slice-created",
			slice: 1,
			sliceTitle: "You see it",
		},
	]);
});

test("an edit of a slice is listed with what it changed, title before description", () => {
	const record = recordWithSession();
	record.slices.create(slice(), api);
	record.atMinute(3);

	record.slices.edit(
		{ project: "AP", slice: 1, description: "Changed.", title: "You see more" },
		sessionOne,
	);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:03:00Z",
		what: "slice-edited",
		session: 1,
		slice: 1,
		sliceTitle: "You see more",
		changed: ["title", "description"],
	});
});

test("an edit of a slice names only what differed", () => {
	const record = emptyRecord();
	record.slices.create(slice(), api);

	record.slices.edit(
		{ project: "AP", slice: 1, title: "You see it", description: "Changed." },
		api,
	);

	assert.deepEqual(record.activityFeed.getOf("AP")[0]?.changed, [
		"description",
	]);
});

test("the slices put in order are listed, without the numbers", () => {
	const record = recordWithSession();
	record.slices.create(slice("You see one"), api);
	record.slices.create(slice("You see two"), api);
	record.atMinute(4);

	record.slices.setOrder({ project: "AP", slices: [2, 1] }, sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:04:00Z",
		what: "slices-ordered",
		session: 1,
	});
});

test("an epic that is created is listed with its number", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.epics.create(epic(), sessionOne);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:02:00Z",
		what: "epic-created",
		session: 1,
		epic: 1,
		epicTitle: "Quality",
	});
});

test("an epic created by an API caller is listed with no session", () => {
	const record = emptyRecord();

	record.epics.create(epic(), api);

	assert.deepEqual(record.activityFeed.getOf("AP").map(readable), [
		{
			at: "2026-12-04T12:00:00Z",
			what: "epic-created",
			epic: 1,
			epicTitle: "Quality",
		},
	]);
});

test("an edit of an epic is listed with what it changed, title before description", () => {
	const record = recordWithSession();
	record.epics.create(epic(), api);
	record.atMinute(3);

	record.epics.edit(
		{ project: "AP", epic: 1, description: "Changed.", title: "Cost" },
		sessionOne,
	);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:03:00Z",
		what: "epic-edited",
		session: 1,
		epic: 1,
		epicTitle: "Cost",
		changed: ["title", "description"],
	});
});

test("an edit of an epic names only what differed", () => {
	const record = emptyRecord();
	record.epics.create(epic(), api);

	record.epics.edit(
		{ project: "AP", epic: 1, title: "Quality", description: "Changed." },
		api,
	);

	assert.deepEqual(record.activityFeed.getOf("AP")[0]?.changed, [
		"description",
	]);
});

test("an edit of an epic's title alone is listed with the title alone", () => {
	const record = emptyRecord();
	record.epics.create(epic(), api);

	record.epics.edit({ project: "AP", epic: 1, title: "Cost" }, api);

	assert.deepEqual(record.activityFeed.getOf("AP")[0]?.changed, ["title"]);
});

test("an edit of an epic in which nothing differs is not listed", () => {
	const record = emptyRecord();
	record.epics.create(epic(), api);

	record.epics.edit({ project: "AP", epic: 1, title: "Quality" }, api);

	assert.deepEqual(
		record.activityFeed.getOf("AP").map((entry) => entry.what),
		["epic-created"],
	);
});

test("an epic and a slice of the same number are listed apart, each as what it is", () => {
	const record = emptyRecord();
	record.epics.create(epic(), api);
	record.atMinute(1);

	record.slices.create(slice(), api);

	assert.deepEqual(record.activityFeed.getOf("AP").map(readable), [
		{
			at: "2026-12-04T12:01:00Z",
			what: "slice-created",
			slice: 1,
			sliceTitle: "You see it",
		},
		{
			at: "2026-12-04T12:00:00Z",
			what: "epic-created",
			epic: 1,
			epicTitle: "Quality",
		},
	]);
});

test("a sign of life is not listed", () => {
	const record = recordWithSession();
	const before = whatIn(record);
	record.atMinute(2);

	record.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(whatIn(record), before);
});

test("model requests and tool runs of the main agent are not listed", () => {
	const record = recordWithSession();
	const before = whatIn(record);
	record.atMinute(5);

	record.reports.take([modelRequest(3), toolRun(4)]);

	assert.deepEqual(whatIn(record), before);
});

test("a sub-agent is listed as started when its first reported request started", () => {
	const record = recordWithSession();
	record.atMinute(5);

	record.reports.take([modelRequest(4, EXPLORE)]);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:03:30Z",
		what: "sub-agent-started",
		session: 1,
		...EXPLORE,
	});
});

test("a sub-agent is listed as started once, however many reports it sends", () => {
	const record = recordWithSession();
	record.atMinute(5);

	record.reports.take([modelRequest(3, EXPLORE), modelRequest(4, EXPLORE)]);

	assert.equal(
		whatIn(record).filter((what) => what === "sub-agent-started").length,
		1,
	);
});

test("a sub-agent is listed as finished when Claude Code reports that it ended, with its start", () => {
	const record = recordWithSession();
	record.atMinute(5);

	record.reports.take([modelRequest(3, EXPLORE), subAgentFinished(4)]);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:04:00Z",
		what: "sub-agent-finished",
		session: 1,
		...EXPLORE,
		startedAt: "2026-12-04T12:02:30Z",
	});
});

test("a sub-agent that finished is not listed as started", () => {
	const record = recordWithSession();
	record.atMinute(5);

	record.reports.take([modelRequest(3, EXPLORE), subAgentFinished(4)]);

	assert.deepEqual(whatIn(record), [
		"sub-agent-finished",
		"session-took-lead",
		"item-created",
	]);
});

test("a sub-agent whose start is not known is listed as finished, with no start", () => {
	const record = recordWithSession();
	record.atMinute(5);

	record.reports.take([subAgentFinished(4)]);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:04:00Z",
		what: "sub-agent-finished",
		session: 1,
		...EXPLORE,
	});
	assert.equal(whatIn(record).includes("sub-agent-started"), false);
});

// AP-158: a sub-agent sent back keeps its id, and works again after its end.

test("a sub-agent at work again after its end is listed as started again, at the start of that work", () => {
	const record = recordWithSession();
	record.atMinute(21);

	record.reports.take([
		modelRequest(1, EXPLORE),
		subAgentFinished(2),
		modelRequest(20, EXPLORE),
	]);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:19:30Z",
		what: "sub-agent-started",
		session: 1,
		...EXPLORE,
	});
	assert.deepEqual(readable(record.activityFeed.getOf("AP")[1]), {
		at: "2026-12-04T12:02:00Z",
		what: "sub-agent-finished",
		session: 1,
		...EXPLORE,
		startedAt: "2026-12-04T12:00:30Z",
	});
});

test("each end of a sub-agent sent back counts from the start of the work it ends", () => {
	const record = recordWithSession();
	record.atMinute(26);

	record.reports.take([
		modelRequest(1, EXPLORE),
		subAgentFinished(2),
		modelRequest(20, EXPLORE),
		subAgentFinished(25),
	]);

	const ends = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "sub-agent-finished")
		.map((entry) => [`${entry.at}`, `${entry.startedAt}`]);
	assert.deepEqual(ends, [
		["2026-12-04T12:25:00Z", "2026-12-04T12:19:30Z"],
		["2026-12-04T12:02:00Z", "2026-12-04T12:00:30Z"],
	]);
	assert.equal(whatIn(record).includes("sub-agent-started"), false);
});

test("a later end with no work since the end before counts from that end", () => {
	const record = recordWithSession();
	record.atMinute(26);

	record.reports.take([
		modelRequest(1, EXPLORE),
		subAgentFinished(2),
		subAgentFinished(25),
	]);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:25:00Z",
		what: "sub-agent-finished",
		session: 1,
		...EXPLORE,
		startedAt: "2026-12-04T12:02:00Z",
	});
});

test("a first end with no work before it, then work after it, still reads with no start", () => {
	const record = recordWithSession();
	record.atMinute(21);

	record.reports.take([subAgentFinished(2), modelRequest(20, EXPLORE)]);

	const end = record.activityFeed
		.getOf("AP")
		.find((entry) => entry.what === "sub-agent-finished");
	assert.equal(end?.startedAt, undefined);
	assert.equal(whatIn(record)[0], "sub-agent-started");
});

test("a sub-agent that finished leaves the start of one still running listed", () => {
	const record = recordWithSession();
	record.atMinute(5);
	const other = { subAgentId: "explore-2", subAgentType: "Explore" };

	record.reports.take([
		modelRequest(3, EXPLORE),
		modelRequest(3, other),
		subAgentFinished(4),
	]);

	assert.deepEqual(
		record.activityFeed
			.getOf("AP")
			.filter((entry) => entry.what === "sub-agent-started")
			.map((entry) => entry.subAgentId),
		["explore-2"],
	);
});

test("a session silent for less than 30 minutes is not listed as found dead", () => {
	const record = recordWithSession();

	record.atMinute(30);

	assert.equal(whatIn(record).includes("session-found-dead"), false);
});

test("a session found dead is listed at the time it was taken for dead", () => {
	const record = recordWithSession();

	record.atMinute(40);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T12:31:00Z",
		what: "session-found-dead",
		session: 1,
	});
});

test("a session that came back is listed, after the entry that found it dead", () => {
	const record = recordWithSession();
	record.atMinute(40);

	record.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(record.activityFeed.getOf("AP").slice(0, 2).map(readable), [
		{ at: "2026-12-04T12:40:00Z", what: "session-came-back", session: 1 },
		{ at: "2026-12-04T12:31:00Z", what: "session-found-dead", session: 1 },
	]);
});

test("a session that came back is found dead again when it falls silent again", () => {
	const record = recordWithSession();
	record.atMinute(40);
	record.signsOfLife.record({ project: "AP", session: 1 });

	record.atMinute(80);

	assert.deepEqual(readable(record.activityFeed.getOf("AP")[0]), {
		at: "2026-12-04T13:10:00Z",
		what: "session-found-dead",
		session: 1,
	});
});

test("a session that handed off is never listed as found dead", () => {
	const record = recordWithSession();
	record.atMinute(4);
	record.handoffs.record(handoffBy(1));

	record.atMinute(90);

	assert.equal(whatIn(record).includes("session-found-dead"), false);
});

test("the feed is newest first", () => {
	const record = recordWithSession();
	record.atMinute(2);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(3);
	record.claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(whatIn(record), [
		"item-finished",
		"item-claimed",
		"session-took-lead",
		"item-created",
	]);
});

test("of two entries of the same time, the one recorded later comes first", () => {
	const record = recordWithSession();
	record.atMinute(2);

	record.claims.beginOnNewItem(task("Another task"), 1);

	assert.deepEqual(whatIn(record).slice(0, 2), [
		"item-claimed",
		"item-created",
	]);
});

// With no session, so that none is found dead while the notes are added.
test("the feed holds the last 50 entries", () => {
	const record = emptyRecord();
	record.workItems.create(task(), api);
	for (let minute = 2; minute < 62; minute++) {
		record.atMinute(minute);
		record.notes.add({ item: "AP-1", text: "A remark." }, api);
	}

	const feed = record.activityFeed.getOf("AP");

	assert.deepEqual(
		[feed.length, feed[0]?.at.toString(), feed[49]?.at.toString()],
		[50, "2026-12-04T13:01:00Z", "2026-12-04T12:12:00Z"],
	);
});

test("the feed's 50 entries are counted after the starts of finished sub-agents are left out", () => {
	const record = recordWithSession();
	record.atMinute(5);
	const finishedSubAgents = Array.from({ length: 30 }, (_, index) => ({
		subAgentId: `explore-${index}`,
		subAgentType: "Explore",
	}));

	record.reports.take(
		finishedSubAgents.flatMap((subAgent) => [
			modelRequest(3, subAgent),
			{ ...subAgentFinished(4), ...subAgent },
		]),
	);

	assert.equal(record.activityFeed.getOf("AP").length, 32);
});

test("the feed of a project holds nothing of another project", () => {
	const record = recordWithSession();
	record.projects.create({ key: "XY", name: "Another project" }, api);

	record.workItems.create({ ...task(), project: "XY" }, api);

	assert.deepEqual(
		record.activityFeed.getOf("XY").map((entry) => entry.item),
		["XY-1"],
	);
});

test("an entry names its work item by the title it has now, not the one it had then", () => {
	const record = recordWithSession();
	record.claims.begin({ item: "AP-1", session: 1 });

	record.workItems.edit({ item: "AP-1", title: "A better title" }, api);

	const titles = record.activityFeed
		.getOf("AP")
		.flatMap((entry) => (entry.item === undefined ? [] : [entry.itemTitle]));
	assert.deepEqual(titles, [
		"A better title",
		"A better title",
		"A better title",
	]);
});

test("a work item of another project with the same number lends it no title", () => {
	const record = recordWithSession();
	record.projects.create({ key: "XY", name: "Another project" }, api);

	record.workItems.create(
		{ ...task("Another project's task"), project: "XY" },
		api,
	);

	assert.deepEqual(
		record.activityFeed.getOf("XY").map((entry) => entry.itemTitle),
		["Another project's task"],
	);
});

// The project of recordWithSession, with AP-1 in slice 1 and epic 1 and held
// by session 1.
function recordWithPlacedClaim(): Setup {
	const record = recordWithSession();
	record.slices.create(slice(), api);
	record.epics.create(epic(), api);
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);
	record.claims.begin({ item: "AP-1", session: 1 });
	return record;
}

function hasPlace(entry: FeedEntry): boolean {
	return "itemSlice" in entry || "itemEpic" in entry;
}

test("a session found dead and one that came back have no slice and no epic, though the work item it holds has both", () => {
	const record = recordWithPlacedClaim();
	record.atMinute(40);

	record.signsOfLife.record({ project: "AP", session: 1 });

	const entries = record.activityFeed
		.getOf("AP")
		.filter(
			({ what }) =>
				what === "session-found-dead" || what === "session-came-back",
		);
	assert.equal(entries.length, 2);
	assert.deepEqual(entries.map(hasPlace), [false, false]);
});

test("a sub-agent's entries have no slice and no epic, though the work item its session holds has both", () => {
	const record = recordWithPlacedClaim();
	record.atMinute(5);

	record.reports.take([
		modelRequest(3, EXPLORE),
		modelRequest(3, { subAgentId: "explore-2", subAgentType: "Explore" }),
		subAgentFinished(4),
	]);

	const entries = record.activityFeed
		.getOf("AP")
		.filter(({ subAgentId }) => subAgentId !== undefined);
	assert.deepEqual(
		entries.map(({ what }) => what),
		["sub-agent-finished", "sub-agent-started"],
	);
	assert.deepEqual(entries.map(hasPlace), [false, false]);
});

test("an end counts from the end before it, not from work that ended after its own end", () => {
	const record = recordWithSession();
	record.atMinute(26);

	record.reports.take([
		modelRequest(1, EXPLORE),
		subAgentFinished(2),
		subAgentFinished(5),
		modelRequest(20, EXPLORE),
		subAgentFinished(25),
	]);

	const ends = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "sub-agent-finished")
		.map((entry) => [`${entry.at}`, `${entry.startedAt}`]);
	assert.deepEqual(ends, [
		["2026-12-04T12:25:00Z", "2026-12-04T12:19:30Z"],
		["2026-12-04T12:05:00Z", "2026-12-04T12:02:00Z"],
		["2026-12-04T12:02:00Z", "2026-12-04T12:00:30Z"],
	]);
});

test("work that began before the end it follows counts from that end", () => {
	const record = recordWithSession();
	record.atMinute(10);

	record.reports.take([
		modelRequest(1, EXPLORE),
		subAgentFinished(2),
		{
			...modelRequest(2, EXPLORE),
			madeAt: noon.add({ minutes: 2, seconds: 10 }),
		},
		subAgentFinished(5),
	]);

	const [latestEnd] = record.activityFeed.getOf("AP");
	assert.equal(`${latestEnd?.startedAt}`, "2026-12-04T12:02:00Z");
});
