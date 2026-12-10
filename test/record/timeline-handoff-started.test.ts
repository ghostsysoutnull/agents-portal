import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";

// AP-261: docs/design/timeline.md, "A session whose handoff has started".

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const SESSION_ID = "11111111-1111-4111-8111-111111111111";

function recordWithASession() {
	const clock = { now: noon };
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => clock.now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, { kind: "api" });
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: SESSION_ID,
	});
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		{ kind: "api" },
	);
	return { record, clock };
}

function handoffStartedAtOf(
	record: ReturnType<typeof recordWithASession>["record"],
): string | undefined {
	return record.timeline
		.getOf("AP", 30)
		.sessions[0]?.handoffStartedAt?.toString();
}

test("a session whose handoff started has its time on the timeline", () => {
	const { record, clock } = recordWithASession();
	clock.now = noon.add({ minutes: 1 });
	const at = record.handoffs.start({ project: "AP", session: 1 });

	assert.equal(at.toString(), "2026-12-04T12:01:00Z");
	assert.equal(handoffStartedAtOf(record), "2026-12-04T12:01:00Z");
});

test("a session that has not started its handoff has no such key", () => {
	const { record } = recordWithASession();

	const lane = record.timeline.getOf("AP", 30).sessions[0];

	assert.equal(lane === undefined, false);
	assert.equal(lane !== undefined && "handoffStartedAt" in lane, false);
});

test("a second start while the first stands records nothing and answers the first time", () => {
	const { record, clock } = recordWithASession();
	clock.now = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	const before = record.log.getEvents("AP").length;
	clock.now = noon.add({ minutes: 2 });

	const at = record.handoffs.start({ project: "AP", session: 1 });

	assert.equal(at.toString(), "2026-12-04T12:01:00Z");
	assert.equal(record.log.getEvents("AP").length, before);
	assert.equal(handoffStartedAtOf(record), "2026-12-04T12:01:00Z");
});

test("a claim after the start ends the handoff, and a later start begins a new one", () => {
	const { record, clock } = recordWithASession();
	clock.now = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	clock.now = noon.add({ minutes: 2 });
	record.claims.begin({ item: "AP-1", session: 1 });

	assert.equal(handoffStartedAtOf(record), undefined);

	clock.now = noon.add({ minutes: 3 });
	record.handoffs.start({ project: "AP", session: 1 });

	assert.equal(handoffStartedAtOf(record), "2026-12-04T12:03:00Z");
});

test("a claim regained by coming back from dead does not end the handoff", () => {
	const { record, clock } = recordWithASession();
	record.claims.begin({ item: "AP-1", session: 1 });
	clock.now = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	clock.now = noon.add({ minutes: 41 });
	const back = record.signsOfLife.record({ project: "AP", session: 1 });
	clock.now = noon.add({ minutes: 42 });

	assert.equal(back.cameBack, true);
	assert.equal(handoffStartedAtOf(record), "2026-12-04T12:01:00Z");
});

test("a handoff started before the window still stands on the timeline", () => {
	const { record, clock } = recordWithASession();
	clock.now = noon.add({ minutes: 1 });
	record.handoffs.start({ project: "AP", session: 1 });
	clock.now = noon.add({ minutes: 20 });
	record.signsOfLife.record({ project: "AP", session: 1 });

	const lane = record.timeline.getOf("AP", 2).sessions[0];

	assert.equal(lane?.handoffStartedAt?.toString(), "2026-12-04T12:01:00Z");
});

test("the start makes no line in the feed", () => {
	const { record, clock } = recordWithASession();
	clock.now = noon.add({ minutes: 1 });
	const before = record.activityFeed.getSince("AP", noon).length;

	record.handoffs.start({ project: "AP", session: 1 });

	assert.equal(record.activityFeed.getSince("AP", noon).length, before);
});
