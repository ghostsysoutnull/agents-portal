import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the tasks AP-1 and AP-2, and the sessions 1 and 2, both
// opened at noon. A session is dead after 30 minutes of silence.
function recordWithTwoSessions(): Setup {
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
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// The claims on AP-1, with their times as text.
function claimsOnFirstTask(claims: Claims) {
	return claims.getOfWorkItem("AP-1").map((claim) => ({
		item: claim.item,
		session: claim.session,
		beganAt: claim.beganAt.toString(),
		endedAt: claim.endedAt?.toString(),
	}));
}

function handoffBy(session: number) {
	return {
		project: "AP",
		session,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

test("a work item that was never claimed has no claims", () => {
	const { claims } = recordWithTwoSessions();

	assert.deepEqual(claims.getOfWorkItem("AP-1"), []);
});

test("a claim that is still held has no end", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);

	assert.deepEqual(claimsOnFirstTask(claims), [
		{
			item: "AP-1",
			session: 1,
			beganAt: "2026-12-04T12:05:00Z",
			endedAt: undefined,
		},
	]);
});

test("a claim ended when its work item was finished", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);

	claims.finish({ item: "AP-1", session: 1 });

	const ended = claimsOnFirstTask(claims).map((claim) => claim.endedAt);
	assert.deepEqual(ended, ["2026-12-04T12:10:00Z"]);
});

test("a claim ended when its session claimed another work item", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);

	claims.begin({ item: "AP-2", session: 1 });

	const ended = claimsOnFirstTask(claims).map((claim) => claim.endedAt);
	assert.deepEqual(ended, ["2026-12-04T12:10:00Z"]);
});

test("a claim ended when its session handed off", () => {
	const { atMinute, claims, handoffs } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);

	handoffs.record(handoffBy(1));

	const ended = claimsOnFirstTask(claims).map((claim) => claim.endedAt);
	assert.deepEqual(ended, ["2026-12-04T12:10:00Z"]);
});

test("the claim of a session found dead ended at its last sign of life", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });

	atMinute(50);

	const ended = claimsOnFirstTask(claims).map((claim) => claim.endedAt);
	assert.deepEqual(ended, ["2026-12-04T12:05:00Z"]);
});

test("a session that got its work item back has a new claim from then on", () => {
	const { atMinute, claims, signsOfLife } = recordWithTwoSessions();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(50);

	signsOfLife.record({ project: "AP", session: 1 });

	const times = claimsOnFirstTask(claims).map(({ beganAt, endedAt }) => ({
		beganAt,
		endedAt,
	}));
	assert.deepEqual(times, [
		{ beganAt: "2026-12-04T12:05:00Z", endedAt: "2026-12-04T12:05:00Z" },
		{ beganAt: "2026-12-04T12:50:00Z", endedAt: undefined },
	]);
});

test("the claims of a work item are in the order they began", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);
	claims.begin({ item: "AP-2", session: 1 });
	atMinute(20);

	claims.begin({ item: "AP-1", session: 2 });

	const sessions = claimsOnFirstTask(claims).map((claim) => claim.session);
	assert.deepEqual(sessions, [1, 2]);
});

test("the claims on other work items are left out", () => {
	const { atMinute, claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(10);

	claims.begin({ item: "AP-2", session: 1 });

	const items = claimsOnFirstTask(claims).map((claim) => claim.item);
	assert.deepEqual(items, ["AP-1"]);
});

test("the claims of a work item that does not exist are refused", () => {
	const { claims } = recordWithTwoSessions();

	const readUnknown = () => claims.getOfWorkItem("AP-9");

	assert.throws(readUnknown, UnknownWorkItemError);
});
