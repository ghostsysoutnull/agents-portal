import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { FindingAlreadyRejectedError } from "../../src/record/finding-already-rejected-error.ts";
import { FindingDoesNotFitError } from "../../src/record/finding-does-not-fit-error.ts";
import { FindingWithdrawnError } from "../../src/record/finding-withdrawn-error.ts";
import { Findings, type NewFinding } from "../../src/record/findings.ts";
import { Projects } from "../../src/record/projects.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownFindingError } from "../../src/record/unknown-finding-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItemDoneError } from "../../src/record/work-item-done-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = {
	readonly database: DatabaseSync;
	readonly log: EventLog;
	readonly claims: Claims;
	readonly workItems: WorkItems;
	readonly findings: Findings;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the tasks AP-1, held by session 1, and AP-2, which is
// open. The project XY has the task XY-1.
function recordWithTaskHeld(): Setup {
	let now = noon;
	const database = new DatabaseSync(":memory:");
	const log = new EventLog(database, { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	const claims = new Claims({
		log,
		workItems,
		sessions,
		readings: readingsOf(log),
	});
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "XY"]) {
		workItems.create(
			{ project, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	sessions.open({ project: "AP", agent: "Claude Code" });
	claims.begin({ item: "AP-1", session: 1 });
	return {
		database,
		log,
		claims,
		workItems,
		findings: new Findings(log, workItems),
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// The same record, with one fault recorded on AP-1 at noon.
function recordWithFault(): Setup {
	const setup = recordWithTaskHeld();
	setup.findings.record(fault(), sessionOne);
	return setup;
}

// The same record, with AP-1 done after one fault was recorded on it.
function recordWithFaultOnDoneWorkItem(): Setup {
	const setup = recordWithFault();
	setup.claims.finish({ item: "AP-1", session: 1 });
	return setup;
}

// A fault on AP-1 that a reviewer found in a developer's work.
function fault(more: Partial<NewFinding> = {}): NewFinding {
	return {
		item: "AP-1",
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
		...more,
	};
}

// A finding on AP-1 that a reviewer reported and that was found not real.
function rejectedFinding(more: Partial<NewFinding> = {}): NewFinding {
	return {
		item: "AP-1",
		foundBy: "reviewer",
		rejected: true,
		text: "The claim is said to be lost, and it is kept.",
		...more,
	};
}

function refuseEventsOfKind(database: DatabaseSync, kind: string): void {
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = '${kind}'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
}

// The kinds of the finding events of the project AP, in the order recorded.
function findingEventKinds(log: EventLog): string[] {
	return log
		.getEvents("AP")
		.map((event) => event.kind)
		.filter((kind) => kind.startsWith("finding-"));
}

function numbersOf(findings: Findings, item: string): number[] {
	return findings.getAll(item).map((finding) => finding.number);
}

// Recording

test("a fault is read back with who found it, whose work it counts against and its text", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(fault(), sessionOne);

	const read = findings.getAll("AP-1").map(({ at, ...rest }) => rest);
	assert.deepEqual(read, [
		{
			number: 1,
			actor: sessionOne,
			foundBy: "reviewer",
			countsAgainst: "developer",
			text: "A held claim is not refused.",
		},
	]);
});

test("recording a finding answers the finding it recorded", () => {
	const { findings } = recordWithFault();

	const recorded = findings.record(rejectedFinding(), api);

	const { at, ...rest } = recorded;
	assert.deepEqual(rest, {
		number: 2,
		actor: api,
		foundBy: "reviewer",
		rejected: true,
		text: "The claim is said to be lost, and it is kept.",
	});
});

test("a finding's time is when it was recorded", () => {
	const { findings, atMinute } = recordWithTaskHeld();
	atMinute(5);

	findings.record(fault(), sessionOne);

	const times = findings.getAll("AP-1").map((finding) => finding.at.toString());
	assert.deepEqual(times, ["2026-12-04T12:05:00Z"]);
});

test("a fault adds one event", () => {
	const { findings, log } = recordWithTaskHeld();

	findings.record(fault(), sessionOne);

	assert.deepEqual(findingEventKinds(log), ["finding-recorded"]);
});

test("a finding keeps the runs it names", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(
		fault({ foundByRun: "a1b2c3", countsAgainstRun: "d4e5f6" }),
		sessionOne,
	);

	const [finding] = findings.getAll("AP-1");
	assert.deepEqual(
		[finding?.foundByRun, finding?.countsAgainstRun],
		["a1b2c3", "d4e5f6"],
	);
});

test("a run that no report has named is accepted", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(fault({ countsAgainstRun: "never-reported" }), sessionOne);

	assert.equal(findings.getAll("AP-1").length, 1);
});

test("a work item with no finding has none", () => {
	const { findings } = recordWithTaskHeld();

	assert.deepEqual(findings.getAll("AP-1"), []);
});

test("an open work item takes a finding", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(
		fault({ item: "AP-2", foundBy: "human", countsAgainst: "main" }),
		api,
	);

	assert.deepEqual(numbersOf(findings, "AP-2"), [1]);
});

test("the same name on both sides is accepted", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(
		fault({ foundBy: "main", countsAgainst: "main" }),
		sessionOne,
	);

	assert.equal(findings.getAll("AP-1").length, 1);
});

test("a name is kept as written, so Main is a sub-agent's name and may name a run", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(fault({ foundBy: "Main", foundByRun: "a1b2c3" }), sessionOne);

	assert.equal(findings.getAll("AP-1")[0]?.foundBy, "Main");
});

// Numbers

test("the findings of a work item are numbered from 1 in the order they were recorded", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(fault({ text: "The first." }), sessionOne);
	findings.record(rejectedFinding({ text: "The second." }), sessionOne);
	findings.record(fault({ text: "The third." }), sessionOne);

	const read = findings
		.getAll("AP-1")
		.map(({ number, text }) => [number, text]);
	assert.deepEqual(read, [
		[1, "The first."],
		[2, "The second."],
		[3, "The third."],
	]);
});

test("each work item numbers its own findings", () => {
	const { findings } = recordWithFault();

	findings.record(fault({ item: "AP-2" }), sessionOne);

	assert.deepEqual(numbersOf(findings, "AP-2"), [1]);
});

// A finding recorded as rejected

test("a finding recorded as rejected is read back as rejected and counts against nobody", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(rejectedFinding(), sessionOne);

	const [finding] = findings.getAll("AP-1");
	assert.deepEqual(
		[finding?.rejected, finding?.countsAgainst],
		[true, undefined],
	);
});

test("a finding recorded as rejected adds two events", () => {
	const { findings, log } = recordWithTaskHeld();

	findings.record(rejectedFinding(), sessionOne);

	assert.deepEqual(findingEventKinds(log), [
		"finding-recorded",
		"finding-rejected",
	]);
});

test("a finding recorded as rejected adds both events or neither", () => {
	const { findings, log, database } = recordWithTaskHeld();
	refuseEventsOfKind(database, "finding-rejected");

	assert.throws(() => findings.record(rejectedFinding(), sessionOne));

	assert.deepEqual(findingEventKinds(log), []);
});

test("a fault that says rejected false is a fault", () => {
	const { findings } = recordWithTaskHeld();

	findings.record(fault({ rejected: false }), sessionOne);

	const [finding] = findings.getAll("AP-1");
	assert.deepEqual(
		[finding?.rejected, finding?.countsAgainst],
		[undefined, "developer"],
	);
});

// What does not fit

const longName = "n".repeat(101);
const longText = "t".repeat(501);

const doesNotFit: readonly (readonly [string, NewFinding])[] = [
	["an empty found by", fault({ foundBy: "" })],
	["a found by of 101 characters", fault({ foundBy: longName })],
	["a found by with a line break", fault({ foundBy: "re\nviewer" })],
	["a found by that starts with a space", fault({ foundBy: " reviewer" })],
	["a found by that ends with a space", fault({ foundBy: "reviewer " })],
	["an empty counts against", fault({ countsAgainst: "" })],
	["a counts against of 101 characters", fault({ countsAgainst: longName })],
	["a counts against with a line break", fault({ countsAgainst: "a\nb" })],
	["a counts against that starts with a space", fault({ countsAgainst: " a" })],
	["a counts against that ends with a space", fault({ countsAgainst: "a " })],
	["a found by with a carriage return", fault({ foundBy: "re\rviewer" })],
	["an empty text", fault({ text: "" })],
	["a text of 501 characters", fault({ text: longText })],
	["a text with a line break", fault({ text: "One line.\nAnother." })],
	["a text with a carriage return", fault({ text: "One line.\rAnother." })],
	[
		"neither counts against nor rejected",
		{ item: "AP-1", foundBy: "reviewer", text: "A fault." },
	],
	[
		"rejected false with no counts against",
		{ item: "AP-1", foundBy: "reviewer", rejected: false, text: "A fault." },
	],
	["both counts against and rejected", fault({ rejected: true })],
	[
		"the run of who found it beside human",
		fault({ foundBy: "human", foundByRun: "a1b2c3" }),
	],
	[
		"the run of who found it beside main",
		fault({ foundBy: "main", foundByRun: "a1b2c3" }),
	],
	[
		"the run it counts against beside human",
		fault({ countsAgainst: "human", countsAgainstRun: "a1b2c3" }),
	],
	[
		"the run it counts against beside main",
		fault({ countsAgainst: "main", countsAgainstRun: "a1b2c3" }),
	],
	[
		"the run it counts against beside rejected",
		rejectedFinding({ countsAgainstRun: "a1b2c3" }),
	],
	["an empty run", fault({ foundByRun: "" })],
	["a run of 101 characters", fault({ countsAgainstRun: longName })],
];

for (const [what, finding] of doesNotFit) {
	test(`a finding with ${what} is refused and nothing is recorded`, () => {
		const { findings, log } = recordWithTaskHeld();

		assert.throws(
			() => findings.record(finding, sessionOne),
			FindingDoesNotFitError,
		);

		assert.deepEqual(findingEventKinds(log), []);
	});
}

test("a name of 100 characters and a text of 500 characters fit", () => {
	const { findings } = recordWithTaskHeld();
	const name = "n".repeat(100);

	findings.record(
		fault({ foundBy: name, countsAgainst: name, text: "t".repeat(500) }),
		sessionOne,
	);

	assert.equal(findings.getAll("AP-1").length, 1);
});

test("a refusal says which field does not fit and what fits", () => {
	const { findings } = recordWithTaskHeld();

	assert.throws(
		() => findings.record(fault({ text: longText }), sessionOne),
		/text.*501.*500/,
	);
});

// Work items that take no finding

test("a done work item takes no finding and is told to file a defect", () => {
	const { findings, log } = recordWithFaultOnDoneWorkItem();

	assert.throws(() => findings.record(fault(), sessionOne), WorkItemDoneError);

	assert.deepEqual(findingEventKinds(log), ["finding-recorded"]);
});

test("a done work item says to file a defect before its finding's fields are judged", () => {
	const { findings } = recordWithFaultOnDoneWorkItem();

	assert.throws(
		() => findings.record(fault({ text: "" }), sessionOne),
		WorkItemDoneError,
	);
});

test("a finding on a work item that does not exist is refused", () => {
	const { findings } = recordWithTaskHeld();

	assert.throws(
		() => findings.record(fault({ item: "AP-9" }), sessionOne),
		UnknownWorkItemError,
	);
});

test("the findings of a work item that does not exist cannot be read", () => {
	const { findings } = recordWithTaskHeld();

	assert.throws(() => findings.getAll("AP-9"), UnknownWorkItemError);
});

// Rejecting

test("a fault that is rejected is read back as rejected and counts against nobody", () => {
	const { findings } = recordWithTaskHeld();
	findings.record(fault({ countsAgainstRun: "d4e5f6" }), sessionOne);

	findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	const [finding] = findings.getAll("AP-1");
	assert.deepEqual(
		[finding?.rejected, finding?.countsAgainst, finding?.countsAgainstRun],
		[true, undefined, undefined],
	);
});

test("a rejected fault keeps its number, its time, who found it and who recorded it", () => {
	const { findings, atMinute } = recordWithTaskHeld();
	findings.record(fault({ foundByRun: "a1b2c3" }), sessionOne);
	atMinute(9);

	findings.reject({ item: "AP-1", number: 1 }, api);

	const [finding] = findings.getAll("AP-1");
	assert.deepEqual(
		{
			number: finding?.number,
			at: finding?.at.toString(),
			actor: finding?.actor,
			foundBy: finding?.foundBy,
			foundByRun: finding?.foundByRun,
		},
		{
			number: 1,
			at: "2026-12-04T12:00:00Z",
			actor: sessionOne,
			foundBy: "reviewer",
			foundByRun: "a1b2c3",
		},
	);
});

test("rejecting a fault adds one event, with the work item and the number", () => {
	const { findings, log } = recordWithFault();

	findings.reject({ item: "AP-1", number: 1 }, api);

	const last = log.getEvents("AP").at(-1);
	assert.deepEqual(
		{ actor: last?.actor, kind: last?.kind, details: last?.details },
		{
			actor: api,
			kind: "finding-rejected",
			details: { item: "AP-1", number: 1 },
		},
	);
});

test("a fault of a done work item can be rejected", () => {
	const { findings } = recordWithFaultOnDoneWorkItem();

	findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.equal(findings.getAll("AP-1")[0]?.rejected, true);
});

test("what a rejected fault counted against stays in the work item's history", () => {
	const { findings, workItems } = recordWithFault();

	findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	const recorded = workItems
		.getHistory("AP-1")
		.find((event) => event.kind === "finding-recorded");
	assert.deepEqual(recorded?.details, {
		item: "AP-1",
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
});

test("rejecting one finding leaves the others as they were", () => {
	const { findings } = recordWithFault();
	findings.record(fault({ text: "The second." }), sessionOne);

	findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.equal(findings.getAll("AP-1")[1]?.countsAgainst, "developer");
});

test("a finding that is already rejected is not rejected again", () => {
	const { findings } = recordWithTaskHeld();
	findings.record(rejectedFinding(), sessionOne);

	assert.throws(
		() => findings.reject({ item: "AP-1", number: 1 }, sessionOne),
		FindingAlreadyRejectedError,
	);
});

test("a withdrawn finding is not rejected", () => {
	const { findings } = recordWithFault();
	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.throws(
		() => findings.reject({ item: "AP-1", number: 1 }, sessionOne),
		FindingWithdrawnError,
	);
});

// Withdrawing

test("a withdrawn finding is left out of the work item's findings", () => {
	const { findings } = recordWithFault();

	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(findings.getAll("AP-1"), []);
});

test("a withdrawn finding keeps its number, so the others keep theirs", () => {
	const { findings } = recordWithFault();
	findings.record(fault({ text: "The second." }), sessionOne);

	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);
	findings.record(fault({ text: "The third." }), sessionOne);

	assert.deepEqual(numbersOf(findings, "AP-1"), [2, 3]);
});

test("withdrawing a finding adds one event, with the work item and the number", () => {
	const { findings, log } = recordWithFault();

	findings.withdraw({ item: "AP-1", number: 1 }, api);

	const last = log.getEvents("AP").at(-1);
	assert.deepEqual(
		{ actor: last?.actor, kind: last?.kind, details: last?.details },
		{
			actor: api,
			kind: "finding-withdrawn",
			details: { item: "AP-1", number: 1 },
		},
	);
});

test("a finding of a done work item can be withdrawn", () => {
	const { findings } = recordWithFaultOnDoneWorkItem();

	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(findings.getAll("AP-1"), []);
});

test("a rejected finding can be withdrawn", () => {
	const { findings } = recordWithTaskHeld();
	findings.record(rejectedFinding(), sessionOne);

	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(findings.getAll("AP-1"), []);
});

test("a finding that is already withdrawn is not withdrawn again", () => {
	const { findings } = recordWithFault();
	findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.throws(
		() => findings.withdraw({ item: "AP-1", number: 1 }, sessionOne),
		FindingWithdrawnError,
	);
});

// Numbers that name no finding

const noSuchNumber = [0, 2, -1, 1.5];

for (const number of noSuchNumber) {
	test(`rejecting the finding ${number} of a work item with one finding is refused`, () => {
		const { findings } = recordWithFault();

		assert.throws(
			() => findings.reject({ item: "AP-1", number }, sessionOne),
			UnknownFindingError,
		);
	});

	test(`withdrawing the finding ${number} of a work item with one finding is refused`, () => {
		const { findings } = recordWithFault();

		assert.throws(
			() => findings.withdraw({ item: "AP-1", number }, sessionOne),
			UnknownFindingError,
		);
	});
}

test("a finding is named within its own work item", () => {
	const { findings } = recordWithFault();

	assert.throws(
		() => findings.withdraw({ item: "AP-2", number: 1 }, sessionOne),
		UnknownFindingError,
	);
});

test("rejecting a finding of a work item that does not exist is refused", () => {
	const { findings } = recordWithTaskHeld();

	assert.throws(
		() => findings.reject({ item: "AP-9", number: 1 }, sessionOne),
		UnknownWorkItemError,
	);
});
