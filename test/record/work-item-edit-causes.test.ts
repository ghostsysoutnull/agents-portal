import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

test("an edit that names the kind a defect already has keeps its cause", () => {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	const task = { project: "AP", title: "The task", description: "" };
	record.workItems.create({ ...task, kind: "task" }, api);
	const defect = record.workItems.create(
		{ ...task, kind: "defect", title: "The defect" },
		api,
	);
	const session = record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: defect, session });
	record.claims.finish({ item: defect, session, cause: "AP-1" });

	record.workItems.edit({ item: defect, kind: "defect", title: "Said" }, api);

	assert.equal(record.workItems.get(defect).cause, "AP-1");
});
