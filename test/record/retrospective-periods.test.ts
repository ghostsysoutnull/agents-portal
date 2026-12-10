import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

// The rules are in docs/design/retrospective.md, "The work after each
// retrospective: the address and the table (AP-251)".

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const NO_SUGGESTIONS = { made: 0, inEffect: 0, helped: 0, withdrawn: 0 };

// The projects AP and XY, with the sessions 1 and 2 of AP and the session 1 of
// XY. The clock stands at noon, so every event is of one moment.
function recordWithSessions(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (let count = 0; count < 2; count++) {
		record.sessions.open({ project: "AP", agent: "Claude Code" });
	}
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return record;
}

function create(record: PortalRecord, kind: WorkItemKind): string {
	return record.workItems.create(
		{ project: "AP", kind, title: `A ${kind}`, description: "" },
		api,
	);
}

// Creates a task, and has session 2 claim and finish it.
function finishTask(record: PortalRecord): string {
	const item = create(record, "task");
	record.claims.begin({ item, session: 2 });
	record.claims.finish({ item, session: 2 });
	return item;
}

// Creates a defect, and has session 2 claim and finish it with the cause.
function finishDefect(record: PortalRecord, cause: string): string {
	const item = create(record, "defect");
	record.claims.begin({ item, session: 2 });
	record.claims.finish({ item, session: 2, cause });
	return item;
}

// Session 1 starts a retrospective. Answers its work item.
function startRetrospective(record: PortalRecord): string {
	return record.retrospectives.start({ project: "AP", session: 1 })
		.retrospective.item;
}

// Session 1 starts a retrospective and finishes its work item.
function closeRetrospective(record: PortalRecord): string {
	const item = startRetrospective(record);
	record.claims.finish({ item, session: 1 });
	return item;
}

function periodsOf(record: PortalRecord, project = "AP") {
	return record.retrospectivePeriods.getOf(project);
}

test("a project with no retrospective has no period", () => {
	const record = recordWithSessions();
	finishTask(record);

	assert.deepEqual(periodsOf(record), []);
});

test("the first entry is the work before retrospective 1, and one entry follows for each retrospective", () => {
	const record = recordWithSessions();
	finishTask(record);
	finishTask(record);
	const first = closeRetrospective(record);
	finishTask(record);
	const second = closeRetrospective(record);

	const periods = periodsOf(record);

	assert.deepEqual(
		periods.map(({ workItems }) => workItems),
		[2, 1, 0],
	);
	assert.deepEqual(
		periods.map(({ retrospective }) => retrospective),
		[
			undefined,
			{ number: 1, item: first, suggestions: NO_SUGGESTIONS },
			{ number: 2, item: second, suggestions: NO_SUGGESTIONS },
		],
	);
});

test("an entry with no usage and no finding holds 0 in every count and sum", () => {
	const record = recordWithSessions();
	finishTask(record);
	closeRetrospective(record);

	assert.deepEqual(periodsOf(record)[0], {
		workItems: 1,
		withUsage: 0,
		costUsd: 0,
		workingMs: 0,
		faultsCaught: 0,
		faultsByHuman: 0,
		defectsCaused: 0,
	});
});

test("work finished while a retrospective is under way is in that retrospective's entry, and its own work item in none", () => {
	const record = recordWithSessions();
	const own = startRetrospective(record);
	finishTask(record);
	record.claims.finish({ item: own, session: 1 });

	const periods = periodsOf(record);

	assert.deepEqual(
		periods.map(({ workItems }) => workItems),
		[0, 1],
	);
});

test("the faults caught count every fault, and the faults by the human only those the human found", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	record.claims.begin({ item, session: 2 });
	const found = (foundBy: string) =>
		record.findings.record(
			{ item, foundBy, text: "A fault.", countsAgainst: "main" },
			api,
		).number;
	found("reviewer");
	found("human");
	record.findings.reject({ item, number: found("human") }, api);
	record.findings.withdraw({ item, number: found("human") }, api);
	record.claims.finish({ item, session: 2 });
	closeRetrospective(record);

	const [before] = periodsOf(record);

	assert.equal(before?.faultsCaught, 2);
	assert.equal(before?.faultsByHuman, 1);
});

test("a defect counts in the entry of the work item that caused it, whenever the defect is finished", () => {
	const record = recordWithSessions();
	const cause = finishTask(record);
	closeRetrospective(record);
	finishDefect(record, cause);
	finishDefect(record, cause);

	const periods = periodsOf(record);

	assert.deepEqual(
		periods.map(({ defectsCaused }) => defectsCaused),
		[2, 0],
	);
	assert.deepEqual(
		periods.map(({ workItems }) => workItems),
		[1, 2],
	);
});

test("a retrospective's suggestions are counted by their state now", () => {
	const record = recordWithSessions();
	const own = startRetrospective(record);
	record.retrospectives.makeKind({
		project: "AP",
		session: 1,
		name: "one",
		belongs: "What belongs here.",
	});
	for (let count = 0; count < 3; count++) {
		record.retrospectives.suggest({
			project: "AP",
			session: 1,
			text: "Change a rule.",
			kind: 1,
		});
	}
	record.retrospectives.setState({
		project: "AP",
		session: 1,
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
	record.retrospectives.setState({
		project: "AP",
		session: 1,
		suggestion: 2,
		state: "withdrawn",
		why: "Not needed.",
	});

	assert.deepEqual(periodsOf(record)[1]?.retrospective?.suggestions, {
		made: 1,
		inEffect: 1,
		helped: 0,
		withdrawn: 1,
	});

	record.claims.finish({ item: own, session: 1 });
	startRetrospective(record);
	record.retrospectives.setState({
		project: "AP",
		session: 1,
		suggestion: 1,
		state: "helped",
		why: "It fell.",
	});

	const periods = periodsOf(record);
	assert.deepEqual(periods[1]?.retrospective?.suggestions, {
		made: 1,
		inEffect: 0,
		helped: 1,
		withdrawn: 1,
	});
	assert.deepEqual(periods[2]?.retrospective?.suggestions, NO_SUGGESTIONS);
});

test("each project has its own periods, and one that does not exist is refused", () => {
	const record = recordWithSessions();
	closeRetrospective(record);

	assert.equal(periodsOf(record).length, 2);
	assert.deepEqual(periodsOf(record, "XY"), []);
	assert.throws(() => periodsOf(record, "QQ"), UnknownProjectError);
});
