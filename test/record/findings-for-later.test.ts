import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { FindingAlreadyRejectedError } from "../../src/record/finding-already-rejected-error.ts";
import { FindingDoesNotFitError } from "../../src/record/finding-does-not-fit-error.ts";
import type { Report } from "../../src/record/reports.ts";
import { WorkItemDoneError } from "../../src/record/work-item-done-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";
const DEVELOPER = { subAgentId: "dev-1", subAgentType: "developer" };
const MINUTE = 60_000;

const TEXT = "The Slice page will need the epic's title.";
const NOTE =
	"A remark for later, found by reviewer on AP-1, The first task: The Slice page will need the epic's title.";

type Setup = PortalRecord & {
	readonly database: DatabaseSync;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// A finding as a test gives it: the fields of the design of AP-56, which the
// record's own type gains with the work item.
type GivenFinding = {
	readonly item?: string;
	readonly foundBy?: string;
	readonly text?: string;
	readonly countsAgainst?: string;
	readonly rejected?: boolean;
	readonly forLater?: string;
	readonly foundByRun?: string;
	readonly countsAgainstRun?: string;
};

// A finding as a test reads it.
type ReadFinding = {
	readonly number: number;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
	readonly forLater?: string;
};

// The project AP has the tasks AP-1, "The first task", held by session 1,
// AP-2, open, AP-3, started and not held, AP-4, done, and AP-5, archived. The
// project XY has the tasks XY-1 and XY-2. All were made at noon.
function recordWithTasks(): Setup {
	let now = noon;
	const database = new DatabaseSync(":memory:");
	const record = assembleRecord(database, { now: () => now });
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	const titles = ["The first task", "The second task", "Three", "Four", "Five"];
	for (const title of titles) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	for (const title of ["One of XY", "Two of XY"]) {
		record.workItems.create(
			{ project: "XY", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.claims.begin({ item: "AP-3", session: 1 });
	record.claims.begin({ item: "AP-4", session: 1 });
	record.claims.finish({ item: "AP-4", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.archive.archiveWorkItem("AP-5", api);
	return {
		...record,
		database,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// Records a finding on AP-1, found by the reviewer, for later and about AP-2
// unless the test says otherwise. A key given as undefined is left out.
function recordFinding(
	record: Setup,
	given: GivenFinding = {},
	actor: Actor = sessionOne,
): ReadFinding {
	const finding = {
		item: "AP-1",
		foundBy: "reviewer",
		text: TEXT,
		forLater: "AP-2",
		...given,
	};
	const withoutUndefined = Object.fromEntries(
		Object.entries(finding).filter(([, value]) => value !== undefined),
	);
	return record.findings.record(withoutUndefined as never, actor);
}

// A fault on AP-1 in the developer's work.
const FAULT: GivenFinding = { forLater: undefined, countsAgainst: "developer" };

const REJECTED: GivenFinding = { forLater: undefined, rejected: true };

function findingsOf(record: Setup, item = "AP-1"): readonly ReadFinding[] {
	return record.findings.getAll(item);
}

function noteTextsOf(record: Setup, item: string): string[] {
	return record.notes.getAll(item).map((note) => note.text);
}

// The events of the project AP from a place of the log on: kind, actor and
// details.
function eventsFrom(record: Setup, place: number) {
	return record.log
		.getEvents("AP")
		.slice(place)
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

function eventCount(record: Setup): number {
	return record.log.getEvents("AP").length;
}

// The line of a finding that does not fit.
function refusal(field: string, problem: string): string {
	return `The finding's "${field}" does not fit: ${problem}. Fix it and record the finding again.`;
}

// The line a finding is refused with, and how many events the refusal added.
function refusedWith(record: Setup, given: GivenFinding) {
	const before = eventCount(record);
	let line = "it was recorded";
	try {
		recordFinding(record, given);
	} catch (error) {
		assert.ok(error instanceof FindingDoesNotFitError, String(error));
		line = error.message;
	}
	return { line, added: eventCount(record) - before };
}

// Recording

test("a finding for later is answered with the work item it concerns, and counts against nobody", () => {
	const record = recordWithTasks();

	const finding = recordFinding(record);

	assert.deepEqual(
		[
			finding.number,
			finding.foundBy,
			finding.text,
			finding.forLater,
			"countsAgainst" in finding,
			"rejected" in finding,
		],
		[1, "reviewer", TEXT, "AP-2", false, false],
	);
});

test("a work item's findings hold its finding for later", () => {
	const record = recordWithTasks();
	recordFinding(record);

	assert.deepEqual(
		findingsOf(record).map(({ number, forLater, countsAgainst, rejected }) => [
			number,
			forLater,
			countsAgainst,
			rejected,
		]),
		[[1, "AP-2", undefined, undefined]],
	);
});

test("recording one adds the finding and then a note on the work item it concerns, by the same session", () => {
	const record = recordWithTasks();
	const before = eventCount(record);

	recordFinding(record, { foundByRun: "rev-1" });

	assert.deepEqual(eventsFrom(record, before), [
		{
			kind: "finding-recorded",
			actor: sessionOne,
			details: {
				item: "AP-1",
				foundBy: "reviewer",
				text: TEXT,
				forLater: "AP-2",
				foundByRun: "rev-1",
			},
		},
		{
			kind: "note-added",
			actor: sessionOne,
			details: { item: "AP-2", text: NOTE },
		},
	]);
});

test("an API caller's finding for later adds both events as an API caller", () => {
	const record = recordWithTasks();
	const before = eventCount(record);

	recordFinding(record, {}, api);

	assert.deepEqual(
		eventsFrom(record, before).map(({ kind, actor }) => [kind, actor]),
		[
			["finding-recorded", api],
			["note-added", api],
		],
	);
});

test("the note is in the notes of the work item it concerns, and the finding's work item has none", () => {
	const record = recordWithTasks();

	recordFinding(record);

	assert.deepEqual(
		[noteTextsOf(record, "AP-2"), noteTextsOf(record, "AP-1")],
		[[NOTE], []],
	);
});

test("the note has the title the finding's work item has at the time of the call", () => {
	const record = recordWithTasks();
	record.workItems.edit({ item: "AP-1", title: "A new title" }, api);

	recordFinding(record, { foundBy: "tester" });

	assert.deepEqual(noteTextsOf(record, "AP-2"), [
		`A remark for later, found by tester on AP-1, A new title: ${TEXT}`,
	]);
});

test("the tasks of the tests have the statuses their refusals need", () => {
	const record = recordWithTasks();

	assert.deepEqual(
		["AP-1", "AP-2", "AP-3", "AP-4", "AP-5"].map(
			(item) => record.workItems.get(item).status,
		),
		["started", "open", "started", "done", "archived"],
	);
});

test("a started work item is taken as the work item a finding concerns", () => {
	const record = recordWithTasks();

	const finding = recordFinding(record, { forLater: "AP-3" });

	assert.deepEqual(
		[finding.forLater, noteTextsOf(record, "AP-3")],
		["AP-3", [NOTE]],
	);
});

test("rejected false beside forLater is taken as not given", () => {
	const record = recordWithTasks();

	const finding = recordFinding(record, { rejected: false });

	assert.deepEqual([finding.forLater, "rejected" in finding], ["AP-2", false]);
});

test("two findings for later about one work item add two notes", () => {
	const record = recordWithTasks();

	recordFinding(record);
	recordFinding(record, { text: "Another remark." });

	assert.deepEqual(
		[findingsOf(record).length, noteTextsOf(record, "AP-2").length],
		[2, 2],
	);
});

// The refusals, in the order of the design's table

const ONE_OUTCOME_REFUSALS: ReadonlyArray<
	readonly [string, GivenFinding, string, string]
> = [
	[
		"countsAgainst and forLater",
		{ countsAgainst: "developer" },
		"forLater",
		"a finding for later counts against nobody, so give countsAgainst or forLater, not both",
	],
	[
		"rejected and forLater",
		{ rejected: true },
		"forLater",
		"a finding is rejected or is for later, so give rejected or forLater, not both",
	],
	[
		"none of the three",
		{ forLater: undefined },
		"countsAgainst",
		"a fault counts against someone, so give countsAgainst, or rejected for a finding that is not real, or forLater for a remark about later work",
	],
	[
		"countsAgainstRun and forLater",
		{ countsAgainstRun: "dev-1" },
		"countsAgainstRun",
		"a finding for later counts against nobody, so it names no run",
	],
];

const WORK_ITEM_REFUSALS: ReadonlyArray<readonly [string, string, string]> = [
	["an empty forLater", "", "it is empty"],
	[
		"a forLater that no work item has",
		"AP-99",
		"there is no work item AP-99 in the project AP",
	],
	[
		"a forLater of another project, whose number this project has too",
		"XY-2",
		"there is no work item XY-2 in the project AP",
	],
	[
		"a forLater in small letters",
		"ap-2",
		"there is no work item ap-2 in the project AP",
	],
	[
		"a forLater with a space after it",
		"AP-2 ",
		"there is no work item AP-2  in the project AP",
	],
	[
		"the finding's own work item",
		"AP-1",
		"AP-1 is the work item this finding is on, so name the work item the remark is about",
	],
	[
		"a done work item",
		"AP-4",
		"AP-4 is done, so name a work item that is open or started, or file a defect for what is wrong in AP-4",
	],
	[
		"an archived work item",
		"AP-5",
		"AP-5 is archived, so name a work item that is open or started",
	],
];

for (const [name, given, field, problem] of ONE_OUTCOME_REFUSALS) {
	test(`${name} is refused with its line, and nothing is recorded`, () => {
		const record = recordWithTasks();

		assert.deepEqual(refusedWith(record, given), {
			line: refusal(field, problem),
			added: 0,
		});
	});
}

for (const [name, forLater, problem] of WORK_ITEM_REFUSALS) {
	test(`${name} is refused with its line, and nothing is recorded`, () => {
		const record = recordWithTasks();

		assert.deepEqual(refusedWith(record, { forLater }), {
			line: refusal("forLater", problem),
			added: 0,
		});
	});
}

test("another project's work item that is refused gets no note", () => {
	const record = recordWithTasks();

	refusedWith(record, { forLater: "XY-2" });

	assert.deepEqual(
		[record.notes.getAll("XY-2"), record.notes.getAll("AP-2")],
		[[], []],
	);
});

test("all three outcomes at once are refused as counts against and rejected are", () => {
	const record = recordWithTasks();

	const { line } = refusedWith(record, {
		countsAgainst: "developer",
		rejected: true,
	});

	assert.equal(
		line,
		refusal(
			"countsAgainst",
			"a rejected finding counts against nobody, so give countsAgainst or rejected, not both",
		),
	);
});

test("a run beside main is refused before a forLater that names no work item", () => {
	const record = recordWithTasks();

	const { line } = refusedWith(record, {
		foundBy: "main",
		foundByRun: "a1",
		forLater: "AP-99",
	});

	assert.match(line, /^The finding's "foundByRun" does not fit: /);
});

test("counts against and rejected beside a run of main are refused at counts against, as before", () => {
	const record = recordWithTasks();

	const { line } = refusedWith(record, {
		foundBy: "main",
		foundByRun: "a1",
		countsAgainst: "developer",
		rejected: true,
		forLater: undefined,
	});

	assert.match(line, /^The finding's "countsAgainst" does not fit: /);
});

test("a text that is too long is refused before a forLater that names no work item", () => {
	const record = recordWithTasks();

	const { line } = refusedWith(record, {
		text: "x".repeat(501),
		forLater: "AP-99",
	});

	assert.match(line, /^The finding's "text" does not fit: /);
});

test("a done work item refuses a finding for later as done, whatever it concerns", () => {
	const record = recordWithTasks();
	const before = eventCount(record);

	assert.throws(
		() => recordFinding(record, { item: "AP-4", forLater: "AP-99" }),
		WorkItemDoneError,
	);

	assert.equal(eventCount(record), before);
});

test("when the note cannot be added, the finding is not kept", () => {
	const record = recordWithTasks();
	const before = eventCount(record);
	record.database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = 'note-added'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);

	assert.throws(() => recordFinding(record));

	assert.deepEqual([eventCount(record), findingsOf(record)], [before, []]);
});

// Rejecting and withdrawing

test("a finding for later that is rejected later is rejected, concerns nothing, and its note stays", () => {
	const record = recordWithTasks();
	recordFinding(record);

	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	const [finding] = findingsOf(record);
	assert.deepEqual(
		[finding?.rejected, finding?.forLater, noteTextsOf(record, "AP-2")],
		[true, undefined, [NOTE]],
	);
});

test("a finding for later that was rejected is not rejected twice", () => {
	const record = recordWithTasks();
	recordFinding(record);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.throws(
		() => record.findings.reject({ item: "AP-1", number: 1 }, sessionOne),
		FindingAlreadyRejectedError,
	);
});

test("a withdrawn finding for later is left out of the findings, and its note stays", () => {
	const record = recordWithTasks();
	recordFinding(record);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(
		[findingsOf(record), noteTextsOf(record, "AP-2")],
		[[], [NOTE]],
	);
});

// The models of its sides

// A model request of the reviewer's run "rev-1" in session 1, made a minute
// after noon.
function reviewerRequest(): Report {
	return {
		...request(0, 1),
		subAgentId: "rev-1",
		subAgentType: "reviewer",
		model: "claude-opus-5-5",
	};
}

// A model request of session 1 under way from one minute after noon to
// another: 100 tokens on Sonnet at medium effort.
function request(
	from: number,
	to: number,
): Extract<Report, { kind: "model-request" }> {
	return {
		kind: "model-request",
		claudeCodeSessionId: FIRST,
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

test("a finding for later has the model of who found it, and no key of a counts against side", () => {
	const record = recordWithTasks();
	record.atMinute(2);
	record.reports.take([reviewerRequest()]);
	recordFinding(record, { foundByRun: "rev-1" });

	const [finding] = record.findingModels.getFindingsOfWorkItem("AP-1");

	assert.deepEqual(
		[
			finding?.foundByModel,
			finding?.foundByEffort,
			Object.keys(finding ?? {}).filter((key) => key.startsWith("counts")),
		],
		["claude-opus-5-5", "medium", []],
	);
});

// Rework

// The developer's run works from minute 1 to 3, a finding is recorded at
// minute 5, and the same run works again from minute 6 to 8.
function recordWithFindingBetweenTwoRequests(given: GivenFinding): Setup {
	const record = recordWithTasks();
	record.atMinute(4);
	record.reports.take([{ ...request(1, 3), ...DEVELOPER }]);
	record.atMinute(5);
	recordFinding(record, given);
	record.atMinute(9);
	record.reports.take([{ ...request(6, 8), ...DEVELOPER }]);
	return record;
}

function reworkMinutesOf(record: Setup): number[] {
	return [
		record.rework.getOfWorkItem("AP-1").workingMs / MINUTE,
		record.totals.getOf("AP").rework.workingMs / MINUTE,
	];
}

test("a finding for later starts no rework, on its work item and in the project", () => {
	const record = recordWithFindingBetweenTwoRequests({});

	assert.deepEqual(reworkMinutesOf(record), [0, 0]);
});

test("a fault at the same place starts rework", () => {
	const record = recordWithFindingBetweenTwoRequests(FAULT);

	assert.deepEqual(reworkMinutesOf(record), [2, 2]);
});

// The figures of the project

function findersIn(record: Setup, from?: Temporal.Instant) {
	const rows = record.totals.getOf("AP", from).finders;
	return rows.map((row) => [
		row.foundBy,
		row.faultsFound,
		row.findingsRejected,
		row.findingsForLater,
	]);
}

test("a finding for later is no fault caught and no finding rejected, in the headline, the rows of faults and the weeks", () => {
	const record = recordWithTasks();
	recordFinding(record);

	const totals = record.totals.getOf("AP");

	assert.deepEqual(
		[
			totals.faultsCaught,
			totals.findingsRejected,
			totals.faultsBy,
			totals.weeks.map((week) => week.faultsCaught),
		],
		[0, 0, [], [0]],
	);
});

test("a finder with nothing but a finding for later has a row, with it counted as for later", () => {
	const record = recordWithTasks();
	recordFinding(record);

	assert.deepEqual(findersIn(record), [["reviewer", 0, 0, 1]]);
});

test("each row of finders counts its faults, its rejected findings and its findings for later apart", () => {
	const record = recordWithTasks();
	recordFinding(record);
	recordFinding(record, { text: "A second remark." });
	recordFinding(record, FAULT);
	recordFinding(record, REJECTED);
	recordFinding(record, { ...FAULT, foundBy: "tester" });

	assert.deepEqual(findersIn(record), [
		["reviewer", 1, 1, 2],
		["tester", 1, 0, 0],
	]);
});

test("a finding for later that is rejected later counts as rejected and no longer as for later", () => {
	const record = recordWithTasks();
	recordFinding(record);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(
		[findersIn(record), record.totals.getOf("AP").findingsRejected],
		[[["reviewer", 0, 1, 0]], 1],
	);
});

test("a withdrawn finding for later is in no row of finders", () => {
	const record = recordWithTasks();
	recordFinding(record);
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(findersIn(record), []);
});

test("a finding for later recorded before a period is in no row of the period, and one in it is", () => {
	const record = recordWithTasks();
	record.atMinute(5);
	recordFinding(record);
	record.atMinute(10);

	assert.deepEqual(
		[
			findersIn(record, noon.add({ minutes: 6 })),
			findersIn(record, noon.add({ minutes: 5 })),
		],
		[[], [["reviewer", 0, 0, 1]]],
	);
});

test("a finding for later found by a main agent on two models counts among the row's mixed findings", () => {
	const record = recordWithTasks();
	record.atMinute(4);
	record.reports.take([
		request(1, 2),
		{ ...request(2, 3), model: "claude-opus-5-5", inputTokens: 5 },
	]);
	record.atMinute(5);
	recordFinding(record, { foundBy: "main" });

	const [row] = record.totals.getOf("AP").finders;

	assert.deepEqual(
		[row?.foundBy, row?.findingsForLater, row?.mixedFindings],
		["main", 1, 1],
	);
});

// The feed

// The feed's entries of findings and of notes, oldest first.
function findingAndNoteEntries(record: Setup) {
	const entries = record.activityFeed.getOf("AP");
	return entries
		.filter(({ what }) => what.startsWith("finding-") || what === "note-added")
		.map(({ what, item, text, foundBy, countsAgainst, forLater }) => ({
			what,
			item,
			text,
			foundBy,
			countsAgainst,
			forLater,
		}))
		.reverse();
}

const FINDING_ENTRY = {
	what: "finding-recorded",
	item: "AP-1",
	text: TEXT,
	foundBy: "reviewer",
	countsAgainst: undefined,
	forLater: "AP-2",
};

const NOTE_ENTRY = {
	what: "note-added",
	item: "AP-2",
	text: NOTE,
	foundBy: undefined,
	countsAgainst: undefined,
	forLater: undefined,
};

test("the feed has one entry for a finding for later, with the work item it concerns, and one for its note", () => {
	const record = recordWithTasks();
	recordFinding(record);

	assert.deepEqual(findingAndNoteEntries(record), [FINDING_ENTRY, NOTE_ENTRY]);
});

test("a finding for later rejected later has one more entry, and the first keeps the work item it concerned", () => {
	const record = recordWithTasks();
	recordFinding(record);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(findingAndNoteEntries(record), [
		FINDING_ENTRY,
		NOTE_ENTRY,
		{
			what: "finding-rejected",
			item: "AP-1",
			text: TEXT,
			foundBy: "reviewer",
			countsAgainst: undefined,
			forLater: undefined,
		},
	]);
});

test("a finding recorded as rejected is still one entry of the feed", () => {
	const record = recordWithTasks();
	recordFinding(record, REJECTED);

	assert.deepEqual(
		findingAndNoteEntries(record).map(({ what }) => what),
		["finding-rejected"],
	);
});
