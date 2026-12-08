import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const SESSION_ID = "11111111-1111-4111-8111-111111111111";

test("a question closed when its session was found dead, which came back, is in its lane, closed", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, { kind: "api" });
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: SESSION_ID,
	});
	now = noon.add({ minutes: 1 });
	record.questions.ask({
		project: "AP",
		session: 1,
		text: "Go on?",
		options: [],
	});
	now = noon.add({ minutes: 41 });
	record.signsOfLife.record({ project: "AP", session: 1 });
	now = noon.add({ minutes: 42 });

	const lane = record.timeline.getOf("AP", 30).sessions[0];
	const [question] = lane?.questions ?? [];

	assert.equal(question?.state, "closed");
	assert.equal(question?.closedBecause, "found-dead");
	assert.equal(question?.closedAt?.toString(), "2026-12-04T12:31:00Z");
});
