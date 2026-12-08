import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionTwo: Actor = { kind: "session", session: 2 };

type Setup = PortalRecord & {
	// The actor and the details of every cause-recorded event of the project
	// AP, oldest first.
	readonly getCauses: () => readonly object[];
	// The ids of the defects the work item caused, as the record has them now.
	readonly getCausedIds: (item: string) => readonly string[];
	// The number of events of the project AP.
	readonly countEvents: () => number;
};

// The project AP has, with the sessions 1 and 2:
// - AP-1, a task that is done, and AP-2, a task that is open;
// - AP-3, a defect done with the cause AP-1;
// - AP-4, a defect done with the cause "unknown";
// - AP-5, a defect that is open, and AP-6, a defect that session 2 holds.
// The project XY has the task XY-1.
function recordWithDefects(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	const kinds = ["task", "task", "defect", "defect", "defect", "defect"];
	for (const kind of kinds as ("task" | "defect")[]) {
		const title = `A ${kind}`;
		record.workItems.create(
			{ project: "AP", kind, title, description: "" },
			api,
		);
	}
	record.workItems.create(
		{ project: "XY", kind: "task", title: "Theirs", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	finishBySessionOne(record, "AP-1");
	finishBySessionOne(record, "AP-3", "AP-1");
	finishBySessionOne(record, "AP-4", "unknown");
	record.claims.begin({ item: "AP-6", session: 2 });
	return {
		...record,
		getCauses: () => record.log.getEvents("AP").flatMap(causeOf),
		getCausedIds: (item) =>
			record.workItems.getCausedBy(item).map((defect) => defect.id),
		countEvents: () => record.log.getEvents("AP").length,
	};
}

function finishBySessionOne(
	record: PortalRecord,
	item: string,
	cause?: string,
): void {
	record.claims.begin({ item, session: 1 });
	record.claims.finish({ item, session: 1, cause });
}

function causeOf({ kind, actor, details }: RecordedEvent): object[] {
	return kind === "cause-recorded" ? [{ actor, details }] : [];
}

// Fails unless the call is refused with the line, and nothing was recorded.
function assertRefused(setup: Setup, call: () => void, line: string): void {
	const eventsBefore = setup.countEvents();
	assert.throws(call, { message: line });
	assert.equal(setup.countEvents(), eventsBefore);
}

test("a defect done with the cause unknown gets its cause", () => {
	const setup = recordWithDefects();

	setup.workItems.recordCause({ item: "AP-4", cause: "AP-1" }, api);

	assert.equal(setup.workItems.get("AP-4").cause, "AP-1");
	assert.deepEqual(setup.getCausedIds("AP-1"), ["AP-3", "AP-4"]);
});

test("a cause that is corrected moves the defect from the old cause to the new one", () => {
	const setup = recordWithDefects();

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	assert.equal(setup.workItems.get("AP-3").cause, "AP-2");
	assert.deepEqual(setup.getCausedIds("AP-1"), []);
	assert.deepEqual(setup.getCausedIds("AP-2"), ["AP-3"]);
});

test("a cause recorded later leaves the defect done", () => {
	const setup = recordWithDefects();

	setup.workItems.recordCause({ item: "AP-4", cause: "AP-1" }, api);

	assert.equal(setup.workItems.get("AP-4").status, "done");
});

test("a cause recorded later records the defect, the cause and who recorded it", () => {
	const setup = recordWithDefects();
	const before = setup.getCauses().length;

	setup.workItems.recordCause({ item: "AP-4", cause: "AP-1" }, sessionTwo);
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	assert.deepEqual(setup.getCauses().slice(before), [
		{ actor: sessionTwo, details: { item: "AP-4", cause: "AP-1" } },
		{ actor: api, details: { item: "AP-3", cause: "AP-2" } },
	]);
});

test("the cause a defect has already records nothing", () => {
	const setup = recordWithDefects();
	const eventsBefore = setup.countEvents();

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-1" }, api);

	assert.equal(setup.countEvents(), eventsBefore);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-1");
});

test("a cause is a work item of any status: open, held, done or archived", () => {
	const setup = recordWithDefects();
	setup.archive.archiveWorkItem("AP-5", api);

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-2");
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-6" }, api);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-6");
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-4" }, api);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-4");
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-5" }, api);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-5");
});

test("the old cause keeps the first record in its history, and the new cause gets the correction", () => {
	const setup = recordWithDefects();
	const causesIn = (item: string) =>
		setup.workItems.getHistory(item).flatMap(causeOf);

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	const first = { item: "AP-3", cause: "AP-1" };
	const correction = { item: "AP-3", cause: "AP-2" };
	assert.deepEqual(
		causesIn("AP-1").map((cause) => (cause as { details: object }).details),
		[first],
	);
	assert.deepEqual(
		causesIn("AP-2").map((cause) => (cause as { details: object }).details),
		[correction],
	);
	assert.deepEqual(
		causesIn("AP-3").map((cause) => (cause as { details: object }).details),
		[first, correction],
	);
});

test("the work since the last retrospective has a corrected defect once, with its newest cause of the period", () => {
	const setup = recordWithDefects();

	setup.workItems.recordCause({ item: "AP-4", cause: "AP-1" }, api);
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	assert.deepEqual(setup.workSinceLast.getOf("AP").defects, [
		{ item: "AP-4", title: "A defect", cause: "AP-1", causeTitle: "A task" },
		{ item: "AP-3", title: "A defect", cause: "AP-2", causeTitle: "A task" },
	]);
});

test("a work item that is not a defect gets no cause", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-1", cause: "AP-2" }, api),
		"Work item AP-1 is not a defect, so it has no cause: record a cause on a defect.",
	);
});

test("a defect that is open gets no cause before its finish", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-5", cause: "AP-1" }, api),
		"Work item AP-5 is not done: its cause is stated when it is finished.",
	);
});

test("a defect that a session holds gets no cause before its finish", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() =>
			setup.workItems.recordCause({ item: "AP-6", cause: "AP-1" }, sessionTwo),
		"Work item AP-6 is not done: its cause is stated when it is finished.",
	);
});

test("an archived defect gets no cause", () => {
	const setup = recordWithDefects();
	setup.archive.archiveWorkItem("AP-5", api);

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-5", cause: "AP-1" }, api),
		"Work item AP-5 is archived: restore it first.",
	);
});

test("the word unknown takes no cause away", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "unknown" }, api),
		'"unknown" is no work item: name the work item that caused AP-3.',
	);
	assert.equal(setup.workItems.get("AP-3").cause, "AP-1");
});

test("a defect is not its own cause", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "AP-3" }, api),
		"Work item AP-3 cannot be the cause of AP-3: name another work item of the same project.",
	);
});

test("a work item of another project is not the cause", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "XY-1" }, api),
		"Work item XY-1 cannot be the cause of AP-3: name another work item of the same project.",
	);
});

test("a cause that names no work item is refused", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "AP-99" }, api),
		"There is no work item AP-99: list the project's work items.",
	);
});

test("a defect that does not exist gets no cause", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-99", cause: "AP-1" }, api),
		"There is no work item AP-99: list the project's work items.",
	);
});

test("the word unknown is refused for a defect with no cause too", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-4", cause: "unknown" }, api),
		'"unknown" is no work item: name the work item that caused AP-4.',
	);
	assert.equal(setup.workItems.get("AP-4").cause, undefined);
});

test("a cause with spaces around the id is refused as another project's", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: " AP-2 " }, api),
		"Work item  AP-2  cannot be the cause of AP-3: name another work item of the same project.",
	);
});

test("a cause that reads as another project's key, such as a word, is refused as another project's", () => {
	const setup = recordWithDefects();

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "zebra" }, api),
		"Work item zebra cannot be the cause of AP-3: name another work item of the same project.",
	);
});

test("a defect edited to another kind after its finish gets no cause", () => {
	const setup = recordWithDefects();
	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	assertRefused(
		setup,
		() => setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api),
		"Work item AP-3 is not a defect, so it has no cause: record a cause on a defect.",
	);
});

test("the lines of a finish stay as they were", () => {
	const setup = recordWithDefects();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.begin({ item: "AP-5", session: 2 });

	assert.throws(
		() => setup.claims.finish({ item: "AP-2", session: 1, cause: "AP-1" }),
		{
			message:
				"Work item AP-2 is not a defect, so it has no cause: finish it again without a cause.",
		},
	);
	assert.throws(
		() => setup.claims.finish({ item: "AP-5", session: 2, cause: "XY-1" }),
		{
			message:
				'Work item XY-1 cannot be the cause of AP-5: name another work item of the same project, or "unknown".',
		},
	);
});

test("a correction alone after a retrospective's start makes one due", () => {
	const setup = recordWithDefects();
	const { retrospective } = setup.retrospectives.start({
		project: "AP",
		session: 1,
	});
	setup.claims.finish({ item: retrospective.item, session: 1 });

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	assert.deepEqual(setup.retrospectives.findDue("AP"), {
		causes: 1,
		since: 1,
	});
});

test("a defect corrected twice after a retrospective's start counts once", () => {
	const setup = recordWithDefects();
	const { retrospective } = setup.retrospectives.start({
		project: "AP",
		session: 1,
	});
	setup.claims.finish({ item: retrospective.item, session: 1 });

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-1" }, api);

	assert.deepEqual(setup.retrospectives.findDue("AP"), {
		causes: 1,
		since: 1,
	});
});

test("a past retrospective keeps the cause it read when the cause is corrected after it", () => {
	const setup = recordWithDefects();
	const { retrospective } = setup.retrospectives.start({
		project: "AP",
		session: 1,
	});
	setup.claims.finish({ item: retrospective.item, session: 1 });

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	const { read } = setup.retrospectiveDetails.getOf("AP", 1);
	assert.deepEqual(read.defects, [
		{ item: "AP-3", title: "A defect", cause: "AP-1", causeTitle: "A task" },
	]);
});

test("a corrected defect edited to another kind stays in the work since the last retrospective, with its newest cause", () => {
	const setup = recordWithDefects();
	setup.workItems.recordCause({ item: "AP-3", cause: "AP-2" }, api);

	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	assert.deepEqual(setup.workSinceLast.getOf("AP").defects, [
		{ item: "AP-3", title: "A defect", cause: "AP-2", causeTitle: "A task" },
	]);
});

test("a corrected cause moves the defect in the totals' rows", () => {
	const setup = recordWithDefects();

	setup.workItems.recordCause({ item: "AP-3", cause: "AP-4" }, api);

	const caused = setup.totals
		.getOf("AP")
		.rows.map(({ kind, defectsCaused }) => ({ kind, defectsCaused }));
	assert.deepEqual(caused, [
		{ kind: "defect", defectsCaused: 1 },
		{ kind: "task", defectsCaused: 0 },
	]);
});
