import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";

// docs/design/timeline.md, "A handoff stands": a claim regained is told by the
// log's order, not by the times of its events.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const SESSION_ID = "11111111-1111-4111-8111-111111111111";

// A clock set to a time that moves on by a nanosecond at each reading, as the
// real clock gives each event of one call its own time.
function recordWithAMovingClock() {
	const clock = { setTo: noon, readings: 0 };
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => {
			clock.readings += 1;
			return clock.setTo.add({ nanoseconds: clock.readings });
		},
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, { kind: "api" });
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: SESSION_ID,
	});
	for (const title of ["A task", "Another task"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			{ kind: "api" },
		);
	}
	return { record, clock };
}

function standingStartOf(
	record: ReturnType<typeof recordWithAMovingClock>["record"],
): Temporal.Instant | undefined {
	return record.timeline.getOf("AP", 30).sessions[0]?.handoffStartedAt;
}

test("a claim regained on a clock that moves at each reading does not end the handoff", () => {
	const { record, clock } = recordWithAMovingClock();
	record.claims.begin({ item: "AP-1", session: 1 });
	clock.setTo = noon.add({ minutes: 1 });
	const startedAt = record.handoffs.start({ project: "AP", session: 1 });
	clock.setTo = noon.add({ minutes: 41 });

	const back = record.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(back, { cameBack: true, item: "AP-1", regained: true });
	assert.equal(standingStartOf(record)?.toString(), startedAt.toString());
});

test("a session that comes back holding nothing and then claims ends its handoff", () => {
	const { record, clock } = recordWithAMovingClock();
	clock.setTo = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	clock.setTo = noon.add({ minutes: 41 });

	const back = record.signsOfLife.record({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(back, { cameBack: true });
	assert.equal(standingStartOf(record), undefined);
});

test("a claim of another work item after a claim regained ends the handoff", () => {
	const { record, clock } = recordWithAMovingClock();
	record.claims.begin({ item: "AP-1", session: 1 });
	clock.setTo = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	clock.setTo = noon.add({ minutes: 41 });

	record.signsOfLife.record({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-2", session: 1 });

	assert.equal(standingStartOf(record), undefined);
});
