import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { feedAndWorkOf } from "../../src/api/activity-work.ts";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { sessionNamesOf } from "../../src/api/session-names.ts";
import { waitingQuestionsOf } from "../../src/api/waiting-questions.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

// What the work of the activity costs: each thing is read once for the
// answer, never once for each work item.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

// The project AP with its slice 1 and epic 1, and so many started work items
// in both, each claimed by a session of its own that waits on a question.
function recordWithStarted(count: number): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.slices.create(
		{ project: "AP", title: "A slice", description: "" },
		api,
	);
	record.epics.create(
		{ project: "AP", title: "An epic", description: "" },
		api,
	);
	for (let number = 1; number <= count; number += 1) {
		const item = record.workItems.create(
			{ project: "AP", kind: "task", title: "A task", description: "" },
			api,
		);
		record.workItems.place({ item, slice: 1 }, api);
		record.workItems.placeInEpic({ item, epic: 1 }, api);
		record.sessions.open({ project: "AP", agent: "Claude Code" });
		record.claims.begin({ item, session: number });
		record.questions.ask({
			project: "AP",
			session: number,
			text: "Which?",
			options: [],
		});
	}
	return record;
}

// How many times the answer reads the project's log.
function logReadsOf(record: PortalRecord): number {
	const { log } = record;
	const getEvents = log.getEvents.bind(log);
	let reads = 0;
	log.getEvents = (project) => {
		reads += 1;
		return getEvents(project);
	};
	feedAndWorkOf(record, "AP", {
		waiting: waitingQuestionsOf(record, "AP"),
		names: sessionNamesOf(record, "AP"),
	});
	log.getEvents = getEvents;
	return reads;
}

test("the log is read as often for six started work items, and six questions that wait, as for one", () => {
	const forOne = logReadsOf(recordWithStarted(1));

	const forSix = logReadsOf(recordWithStarted(6));

	assert.equal(forSix, forOne);
});

test("a started work item with no entry in the feed is a fault, not an answer without its last", () => {
	const record = recordWithStarted(1);
	record.activityFeed.getWithLastOf = () => ({ feed: [], last: new Map() });

	const names = sessionNamesOf(record, "AP");

	assert.throws(
		() => feedAndWorkOf(record, "AP", { waiting: [], names }),
		/AP-1 has no entry/,
	);
});
