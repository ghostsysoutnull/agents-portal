import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { EventLog } from "../../src/record/event-log.ts";

// What reading the retrospectives costs: their summaries come from the read of
// the project's events that getAll makes, with no read for each retrospective.
// The rules are in docs/design/retrospective.md, "The Quality page and the
// feed, second part (AP-142)".

const noon = Temporal.Instant.from("2026-12-06T12:00:00Z");
const api: Actor = { kind: "api" };

// The project AP with the session 1, which starts so many retrospectives one
// after the other, each finished with a closing note.
function recordWithDone(count: number): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	for (let number = 1; number <= count; number++) {
		const { retrospective } = record.retrospectives.start({
			project: "AP",
			session: 1,
		});
		record.claims.finish({
			item: retrospective.item,
			session: 1,
			closingNote: `Retrospective ${number} is done.`,
		});
	}
	return record;
}

// How many times the call reads the log, counted by a wrapper around the
// log's getEvents that every reader of the record shares.
function readsOf(log: EventLog, call: () => unknown): number {
	const getEvents = log.getEvents.bind(log);
	let reads = 0;
	log.getEvents = (project) => {
		reads += 1;
		return getEvents(project);
	};
	call();
	log.getEvents = getEvents;
	return reads;
}

test("reading three retrospectives done reads the log as often as reading one", () => {
	const one = recordWithDone(1);
	const three = recordWithDone(3);

	const readsForOne = readsOf(one.log, () => one.retrospectives.getAll("AP"));
	const readsForThree = readsOf(three.log, () =>
		three.retrospectives.getAll("AP"),
	);

	assert.equal(
		three.retrospectives.getAll("AP").filter(({ summary }) => summary).length,
		3,
	);
	assert.equal(readsForThree, readsForOne);
});
