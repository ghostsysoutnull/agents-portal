import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import {
	type ClaimReading,
	readClaims,
} from "../../src/record/claim-reading.ts";
import type { Actor } from "../../src/record/event.ts";
import { ProjectReadings } from "../../src/record/project-readings.ts";
import type { Report } from "../../src/record/reports.ts";
import { Silence } from "../../src/record/silence.ts";
import { findCauseIn, workItemsIn } from "../../src/record/work-items.ts";
import { readWorkUpTo } from "../../src/record/work-reading.ts";

// What the portal keeps of a project, ProjectReadings, against the ways of
// working the same out from the whole list of events.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_SESSION_ID = "22222222-2222-4222-8222-222222222222";
const SUB_AGENT = { subAgentId: "explore-1", subAgentType: "Explore" };
const MINUTE = 60_000;

type Setup = {
	readonly record: PortalRecord;
	readonly readings: ProjectReadings;
	readonly silence: Silence;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the work items AP-1 and AP-2 and the sessions 1 and 2.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const silence = new Silence();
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
	for (const claudeCodeSessionId of [SESSION_ID, OTHER_SESSION_ID]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		record,
		readings: new ProjectReadings(record.log, silence),
		silence,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function modelRequest(session: string, from: number, to: number): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: session,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
	};
}

function subAgentRequest(session: string, from: number, to: number): Report {
	return { ...modelRequest(session, from, to), ...SUB_AGENT };
}

// Times are in the text: JSON.stringify writes each Temporal.Instant as its
// text, which deepEqual could not tell apart.
function textOf(value: unknown): string {
	return JSON.stringify(value);
}

function claimsTextOf(reading: ClaimReading, time: Temporal.Instant): string {
	return textOf({
		held: reading.getHeld(),
		lapsed: reading.getLapsed(),
		ended: reading.getEnded(),
		byWorkItem: [...reading.getByWorkItem()],
		upTo: reading.getAllUpTo(time),
	});
}

function expectSameClaims(setup: Setup, time: Temporal.Instant): void {
	const { record, readings, silence } = setup;
	const events = record.log.getEvents("AP");
	assert.equal(
		claimsTextOf(readings.readClaims("AP", time), time),
		claimsTextOf(readClaims(events, silence, time), time),
	);
}

function expectSameWork(setup: Setup, time: Temporal.Instant): void {
	const { record, readings, silence } = setup;
	const kept = readings.readWorkUpTo("AP", time);
	const whole = readWorkUpTo(record.log.getEvents("AP"), silence, time);
	assert.equal(textOf(kept.runs), textOf(whole.runs));
	assert.equal(textOf(kept.claims), textOf(whole.claims));
	assert.equal(kept.events, whole.events);
}

function expectSameWorkItems(setup: Setup): void {
	const { record, readings } = setup;
	const events = record.log.getEvents("AP");
	const whole = workItemsIn(events);
	assert.equal(textOf(readings.getWorkItems("AP")), textOf(whole));
	for (const { id } of whole) {
		assert.equal(
			readings.findWorkItem("AP", id)?.cause,
			findCauseIn(events, id),
		);
	}
}

test("the claims kept are the claims read from the whole list at a time past the limit of silence, at an earlier time, and after one more event", () => {
	const setup = recordWithTwoSessions();
	const { record } = setup;
	record.claims.begin({ item: "AP-1", session: 1 });
	record.reports.take([modelRequest(SESSION_ID, 1, 2)]);

	expectSameClaims(setup, noon.add({ minutes: 45 }));
	expectSameClaims(setup, noon.add({ minutes: 10 }));
	setup.atMinute(50);
	record.reports.take([modelRequest(SESSION_ID, 49, 50)]);
	expectSameClaims(setup, noon.add({ minutes: 60 }));
	expectSameClaims(setup, noon.add({ minutes: 100 }));
});

test("the claims kept are cut on a copy: the cut at a later time does not end a claim for an earlier one", () => {
	const setup = recordWithTwoSessions();
	setup.record.claims.begin({ item: "AP-1", session: 1 });

	setup.readings.readClaims("AP", noon.add({ minutes: 45 }));
	const early = setup.readings.readClaims("AP", noon.add({ minutes: 10 }));

	assert.deepEqual(
		early.getHeld().map(({ item }) => item),
		["AP-1"],
	);
});

test("the work items, claims and runs handed out before an event are the same after it", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	record.claims.begin({ item: "AP-1", session: 1 });
	record.reports.take([modelRequest(SESSION_ID, 1, 2)]);
	const workItems = readings.getWorkItems("AP");
	const claims = readings.readClaims("AP", noon.add({ minutes: 5 }));
	const work = readings.readWork("AP");
	const before = textOf([workItems, claimsTextOf(claims, noon), work.runs]);

	record.workItems.create(
		{ project: "AP", kind: "task", title: "A third", description: "" },
		api,
	);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.reports.take([
		modelRequest(SESSION_ID, 2, 3),
		subAgentRequest(SESSION_ID, 3, 4),
	]);
	readings.readWork("AP");

	assert.equal(
		textOf([workItems, claimsTextOf(claims, noon), work.runs]),
		before,
	);
	assert.equal(Object.isFrozen(workItems), true);
	assert.equal(Object.isFrozen(work.runs), true);
	assert.equal(Object.isFrozen(work.runs[0]?.usage), true);
	assert.equal(Object.isFrozen(work.runs[0]?.underWay), true);
});

test("a report made during a claim and recorded after the claim ended is usage of its work item", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	setup.atMinute(1);
	record.claims.begin({ item: "AP-1", session: 1 });
	readings.readWork("AP");
	setup.atMinute(10);
	record.claims.finish({ item: "AP-1", session: 1 });
	expectSameWork(setup, noon.add({ minutes: 10 }));

	record.reports.take([modelRequest(SESSION_ID, 4, 5)]);

	expectSameWork(setup, noon.add({ minutes: 10 }));
	const [main] = readings.readWorkUpTo("AP", noon.add({ minutes: 10 })).runs;
	assert.deepEqual(
		main?.usage.map((entry) => entry.item),
		["AP-1"],
	);
});

test("the runs kept are not worked out again when the claims after the cut are the same", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	record.claims.begin({ item: "AP-1", session: 1 });
	record.reports.take([
		modelRequest(SESSION_ID, 1, 2),
		modelRequest(OTHER_SESSION_ID, 1, 2),
	]);
	const [, otherBefore] = readings.readWorkUpTo(
		"AP",
		noon.add({ minutes: 5 }),
	).runs;

	setup.atMinute(6);
	record.reports.take([modelRequest(SESSION_ID, 5, 6)]);
	const work = readings.readWorkUpTo("AP", noon.add({ minutes: 7 }));

	assert.equal(work.runs[1], otherBefore);
	expectSameWork(setup, noon.add({ minutes: 7 }));
});

test("the runs kept are the runs read from the whole list after a claim begins, a claim ends and a cut ends one", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	record.claims.begin({ item: "AP-1", session: 1 });
	record.reports.take([modelRequest(SESSION_ID, 1, 2)]);
	const steps = [
		() => record.claims.begin({ item: "AP-2", session: 2 }),
		() => record.claims.finish({ item: "AP-2", session: 2 }),
		() => record.reports.take([modelRequest(SESSION_ID, 8, 9)]),
	];

	for (const step of steps) {
		step();
		expectSameWork(setup, noon.add({ minutes: 10 }));
		expectSameWork(setup, noon.add({ minutes: 100 }));
		expectSameWork(setup, noon.add({ minutes: 10 }));
	}
	assert.equal(readings.readWork("AP").runs.length, 2);
});

test("the work items kept are the work items of the whole list after each event", () => {
	const setup = recordWithTwoSessions();
	const { record } = setup;
	const newGroup = { project: "AP", title: "A thing", description: "" };
	const stepsOnRecord: readonly (() => void)[] = [
		() => record.workItems.create({ ...newGroup, kind: "defect" }, api),
		() => record.workItems.edit({ item: "AP-3", title: "Another title" }, api),
		() => record.workItems.edit({ item: "AP-3", description: "Why." }, api),
		() => record.workItems.edit({ item: "AP-3", kind: "task" }, api),
		() => record.workItems.edit({ item: "AP-3", kind: "defect" }, api),
		() => record.slices.create(newGroup, api),
		() => record.epics.create(newGroup, api),
		() => record.workItems.place({ item: "AP-3", slice: 1 }, api),
		() => record.workItems.placeInEpic({ item: "AP-3", epic: 1 }, api),
		() => record.workItems.takeOutOfSlice("AP-3", api),
		() => record.workItems.takeOutOfEpic("AP-3", api),
		() => record.claims.begin({ item: "AP-1", session: 1 }),
		() => record.claims.finish({ item: "AP-1", session: 1 }),
		() => record.claims.begin({ item: "AP-3", session: 1 }),
		() => record.claims.finish({ item: "AP-3", session: 1, cause: "AP-1" }),
		() => record.archive.archiveWorkItem("AP-2", api),
		() => record.archive.restoreWorkItem("AP-2", api),
	];
	expectSameWorkItems(setup);

	for (const step of stepsOnRecord) {
		step();
		expectSameWorkItems(setup);
	}
	assert.equal(setup.readings.findWorkItem("AP", "AP-3")?.cause, "AP-1");
});

test("a sub-agent that reports again is read with its new report", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	const time = noon.add({ minutes: 10 });
	record.reports.take([subAgentRequest(SESSION_ID, 1, 2)]);
	readings.readWorkUpTo("AP", time);

	record.reports.take([subAgentRequest(SESSION_ID, 3, 4)]);

	expectSameWork(setup, time);
	const subAgent = readings.readWorkUpTo("AP", time).runs[1];
	assert.equal(subAgent?.usage.length, 2);
});

test("a sub-agent that finishes is read with its finish", () => {
	const setup = recordWithTwoSessions();
	const { record, readings } = setup;
	const time = noon.add({ minutes: 10 });
	record.reports.take([subAgentRequest(SESSION_ID, 1, 2)]);
	readings.readWorkUpTo("AP", time);

	record.reports.take([
		{
			kind: "sub-agent-finished",
			claudeCodeSessionId: SESSION_ID,
			madeAt: noon.add({ minutes: 5 }),
			...SUB_AGENT,
			model: "claude-haiku-5-5",
		},
	]);

	expectSameWork(setup, time);
	const subAgent = readings.readWorkUpTo("AP", time).runs[1];
	assert.equal(subAgent?.finishedAt?.toString(), "2026-12-04T12:05:00Z");
});
