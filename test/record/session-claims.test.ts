import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

// The project AP has the tasks AP-1 and AP-2, and the sessions 1 and 2, both
// opened at noon.
function recordWithTwoSessions() {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const title of ["The first task", "The second task"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes: number) => {
			now = noon.add({ minutes });
		},
	};
}

// The claims of a session of AP, as item, beginning and end in text.
function claimsOfSession(claims: Claims, session: number) {
	return claims.getOfSession("AP", session).map((claim) => ({
		item: claim.item,
		beganAt: claim.beganAt.toString(),
		endedAt: claim.endedAt?.toString(),
	}));
}

test("a session that claimed nothing has no claims", () => {
	const { claims } = recordWithTwoSessions();

	assert.deepEqual(claims.getOfSession("AP", 1), []);
});

test("the claims of a session are those it made, ended or held, oldest first", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(5);
	claims.begin({ item: "AP-2", session: 1 });

	assert.deepEqual(claimsOfSession(claims, 1), [
		{
			item: "AP-1",
			beganAt: "2026-12-04T12:00:00Z",
			endedAt: "2026-12-04T12:05:00Z",
		},
		{ item: "AP-2", beganAt: "2026-12-04T12:05:00Z", endedAt: undefined },
	]);
});

test("a claim of another session is not among them", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	claims.begin({ item: "AP-2", session: 2 });

	assert.deepEqual(
		claimsOfSession(claims, 2).map(({ item }) => item),
		["AP-2"],
	);
});

test("the claims of a session that is not there are none, and of a project that is not there are refused", () => {
	const { claims } = recordWithTwoSessions();

	assert.deepEqual(claims.getOfSession("AP", 9), []);
	assert.throws(() => claims.getOfSession("XY", 1), UnknownProjectError);
});

test("a claim of a session found dead ended at its last sign of life", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	atMinute(50);

	assert.deepEqual(claimsOfSession(claims, 1), [
		{
			item: "AP-1",
			beganAt: "2026-12-04T12:00:00Z",
			endedAt: "2026-12-04T12:00:00Z",
		},
	]);
});
