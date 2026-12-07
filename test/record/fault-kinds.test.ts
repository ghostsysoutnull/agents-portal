import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";

// The rules are in docs/design/retrospective.md, "Kinds of fault, and findings
// sorted into them (AP-125)".

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The projects AP and XY. AP has the tasks AP-1 and AP-2 and the sessions 1, 2
// and 3, XY the task XY-1 and the session 1. Every session opened at noon. A
// session is dead after 30 minutes of silence.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "XY"]) {
		record.workItems.create(
			{ project, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	for (let count = 0; count < 3; count++) {
		record.sessions.open({ project: "AP", agent: "Claude Code" });
	}
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// Session 1 starts retrospective 1 of AP, whose work item is AP-3.
function recordUnderWay(): Setup {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	return record;
}

function handoffBy(session: number) {
	return {
		project: "AP",
		session,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	};
}

function bySession(session: number): Actor {
	return { kind: "session", session };
}

function countOf(record: PortalRecord, project = "AP"): number {
	return record.log.getEvents(project).length;
}

// Every event of the project after the given number of events, without its
// sequence and its time.
function eventsAfter(
	record: PortalRecord,
	count: number,
	project = "AP",
): readonly object[] {
	return record.log
		.getEvents(project)
		.slice(count)
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

function fault(record: PortalRecord, item: string, text = "A fault."): number {
	return record.findings.record(
		{ item, foundBy: "reviewer", text, countsAgainst: "main" },
		api,
	).number;
}

function rejectedFinding(
	record: PortalRecord,
	item: string,
	text = "Not real.",
): number {
	return record.findings.record(
		{ item, foundBy: "tester", text, rejected: true },
		api,
	).number;
}

function forLaterFinding(record: PortalRecord, item: string): number {
	return record.findings.record(
		{ item, foundBy: "reviewer", text: "Later.", forLater: "AP-2" },
		api,
	).number;
}

function makeKind(
	record: PortalRecord,
	name: string,
	{ session = 1, belongs = "What belongs here." } = {},
) {
	return record.retrospectives.makeKind({
		project: "AP",
		session,
		name,
		belongs,
	});
}

type Entry = { item: string; number: number; kind: number };

function sort(record: PortalRecord, findings: Entry[], session = 1) {
	return record.retrospectives.sort({ project: "AP", session, findings });
}

// Each kind's number, name, and counts, without what belongs under it.
function countsOf(record: PortalRecord, project = "AP") {
	return record.retrospectives
		.getKinds(project)
		.map(({ number, name, faultsCaught, findingsRejected }) => ({
			number,
			name,
			faultsCaught,
			findingsRejected,
		}));
}

// The findings under no kind, each by its work item and number.
function unsortedOf(record: PortalRecord, project = "AP") {
	const { findings, rest } = record.retrospectives.getUnsorted(project);
	return {
		findings: findings.map(({ item, number }) => `${item}/${number}`),
		rest,
	};
}

// Asserts that the call is refused with the line, and adds no event to AP or
// XY.
function assertRefused(
	record: PortalRecord,
	call: () => unknown,
	line: string,
): void {
	const before = [countOf(record), countOf(record, "XY")];
	assert.throws(call, (error: unknown) => {
		assert.ok(error instanceof Error);
		assert.equal(error.message, line);
		return true;
	});
	assert.deepEqual([countOf(record), countOf(record, "XY")], before);
}

// Making a kind

test("kinds are numbered from 1 within the project, each with its kind-created by the session", () => {
	const record = recordUnderWay();
	const before = countOf(record);

	const first = makeKind(record, "a rule with a gap", {
		belongs: "A rule that leaves a case unsaid.",
	});
	const second = makeKind(record, "a test that cannot fail");

	assert.deepEqual(first, {
		number: 1,
		name: "a rule with a gap",
		belongs: "A rule that leaves a case unsaid.",
		faultsCaught: 0,
		findingsRejected: 0,
	});
	assert.equal(second.number, 2);
	assert.deepEqual(eventsAfter(record, before), [
		{
			kind: "kind-created",
			actor: bySession(1),
			details: {
				kind: 1,
				name: "a rule with a gap",
				belongs: "A rule that leaves a case unsaid.",
			},
		},
		{
			kind: "kind-created",
			actor: bySession(1),
			details: {
				kind: 2,
				name: "a test that cannot fail",
				belongs: "What belongs here.",
			},
		},
	]);
});

test("each project counts its own kinds, and a name of AP is free in XY", () => {
	const record = recordUnderWay();
	makeKind(record, "a rule with a gap");
	makeKind(record, "a test that cannot fail");
	record.retrospectives.start({ project: "XY", session: 1 });

	const kind = record.retrospectives.makeKind({
		project: "XY",
		session: 1,
		name: "a rule with a gap",
		belongs: "What belongs here.",
	});

	assert.equal(kind.number, 1);
	assert.deepEqual(
		countsOf(record, "XY").map(({ number }) => number),
		[1],
	);
	assert.deepEqual(
		countsOf(record).map(({ number }) => number),
		[1, 2],
	);
});

test("a kind's fields at their limits are made", () => {
	const record = recordUnderWay();

	const kind = makeKind(record, "n".repeat(100), { belongs: "b".repeat(500) });

	assert.equal(kind.name.length, 100);
	assert.equal(kind.belongs.length, 500);
});

const NAME_PROBLEMS: ReadonlyArray<readonly [string, string]> = [
	["", "it is empty"],
	["n".repeat(101), "it is 101 characters long and the limit is 100"],
	["a rule\nwith a gap", "it has a line break"],
	["a rule\rwith a gap", "it has a line break"],
	[" a rule with a gap", "it starts or ends with a space"],
	["a rule with a gap ", "it starts or ends with a space"],
];

for (const [name, problem] of NAME_PROBLEMS) {
	test(`a name that breaks a rule is refused: ${problem}`, () => {
		const record = recordUnderWay();

		assertRefused(
			record,
			() => makeKind(record, name),
			`The kind's "name" does not fit: ${problem}. Fix it and make the kind again.`,
		);
	});
}

const BELONGS_PROBLEMS: ReadonlyArray<readonly [string, string]> = [
	["", "it is empty"],
	["b".repeat(501), "it is 501 characters long and the limit is 500"],
	["One line.\nTwo lines.", "it has a line break"],
];

for (const [belongs, problem] of BELONGS_PROBLEMS) {
	test(`what belongs under a kind is refused when it breaks a rule: ${problem}`, () => {
		const record = recordUnderWay();

		assertRefused(
			record,
			() => makeKind(record, "a rule with a gap", { belongs }),
			`The kind's "belongs" does not fit: ${problem}. Fix it and make the kind again.`,
		);
	});
}

test("what belongs under a kind may start and end with a space", () => {
	const record = recordUnderWay();

	const kind = makeKind(record, "a rule with a gap", { belongs: " Spaced. " });

	assert.equal(kind.belongs, " Spaced. ");
});

test("the name is judged before what belongs under it", () => {
	const record = recordUnderWay();

	assertRefused(
		record,
		() => makeKind(record, "", { belongs: "" }),
		`The kind's "name" does not fit: it is empty. Fix it and make the kind again.`,
	);
});

test("a name the project has already, in another case, is refused with the older kind's name", () => {
	const record = recordUnderWay();
	makeKind(record, "a test that cannot fail");
	makeKind(record, "A Rule with a Gap");

	assertRefused(
		record,
		() => makeKind(record, "a rule with a GAP"),
		`Kind 2 is named "A Rule with a Gap" already: sort the findings under it, or choose another name.`,
	);
});

test("a name that differs from another by a full stop is made", () => {
	const record = recordUnderWay();
	makeKind(record, "a rule with a gap");

	const kind = makeKind(record, "a rule with a gap.");

	assert.equal(kind.number, 2);
});

test("what belongs under a kind that does not fit is refused before a name that is taken", () => {
	const record = recordUnderWay();
	makeKind(record, "a rule with a gap");

	assertRefused(
		record,
		() => makeKind(record, "a rule with a gap", { belongs: "" }),
		`The kind's "belongs" does not fit: it is empty. Fix it and make the kind again.`,
	);
});

// Who may write

const NONE_UNDER_WAY =
	"No retrospective is under way in project AP: start one first.";

const NOT_HELD_BY_2 =
	"Session 2 does not hold retrospective 1, work item AP-3: start the retrospective to take it over.";

const HELD_BY_1_NOT_2 =
	"Session 2 does not hold retrospective 1, work item AP-3: session 1 holds it, so ask that session to finish or hand off.";

// Each write, by the given session, with fields that fit.
function writesBy(record: Setup, session: number) {
	return [
		() => makeKind(record, "another kind", { session }),
		() => sort(record, [{ item: "AP-1", number: 1, kind: 1 }], session),
	];
}

// AP-1 has a fault, and AP has kind 1, made in retrospective 1, which session
// 1 then finishes.
function recordWithKindAndNoneUnderWay(): Setup {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "a rule with a gap");
	return record;
}

test("both writes are refused when the project has no retrospective", () => {
	const record = recordWithSessions();
	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused when the newest retrospective is closed", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.claims.finish({ item: "AP-3", session: 1 });

	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused when the newest retrospective is archived", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.claims.begin({ item: "AP-2", session: 1 });
	record.archive.archiveWorkItem("AP-3", api);

	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused to a session while another live session holds the retrospective", () => {
	const record = recordWithKindAndNoneUnderWay();

	for (const write of writesBy(record, 2)) {
		assertRefused(record, write, HELD_BY_1_NOT_2);
	}
});

test("both writes are refused to a session while no session holds the retrospective", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.claims.begin({ item: "AP-2", session: 1 });

	for (const write of writesBy(record, 2)) {
		assertRefused(record, write, NOT_HELD_BY_2);
	}
});

test("the session that took the retrospective over makes a kind and sorts", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.handoffs.record(handoffBy(1));
	record.retrospectives.start({ project: "AP", session: 2 });

	makeKind(record, "another kind", { session: 2 });
	sort(record, [{ item: "AP-1", number: 1, kind: 2 }], 2);

	assert.deepEqual(countsOf(record), [
		{
			number: 1,
			name: "a rule with a gap",
			faultsCaught: 0,
			findingsRejected: 0,
		},
		{ number: 2, name: "another kind", faultsCaught: 1, findingsRejected: 0 },
	]);
});

test("in the record alone, a dead session that held the retrospective is refused", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.atMinute(31);

	for (const write of writesBy(record, 1)) {
		assertRefused(
			record,
			write,
			"Session 1 does not hold retrospective 1, work item AP-3: start the retrospective to take it over.",
		);
	}
});

test("both writes in a project that does not exist are refused", () => {
	const record = recordUnderWay();
	const before = countOf(record);

	assert.throws(
		() =>
			record.retrospectives.makeKind({
				project: "QQ",
				session: 1,
				name: "a rule with a gap",
				belongs: "What belongs here.",
			}),
		UnknownProjectError,
	);
	assert.throws(
		() =>
			record.retrospectives.sort({
				project: "QQ",
				session: 1,
				findings: [{ item: "QQ-1", number: 1, kind: 1 }],
			}),
		UnknownProjectError,
	);
	assert.equal(countOf(record), before);
});

test("both writes by a session the project does not have are refused, before the retrospective is read", () => {
	const record = recordWithSessions();
	const before = countOf(record);

	for (const write of writesBy(record, 9)) {
		assert.throws(write, UnknownSessionError);
	}
	assert.equal(countOf(record), before);
});

test("both writes by a session that has ended are refused, before the retrospective is read", () => {
	const record = recordWithKindAndNoneUnderWay();
	record.handoffs.record(handoffBy(1));
	const before = countOf(record);

	for (const write of writesBy(record, 1)) {
		assert.throws(write, SessionEndedError);
	}
	assert.equal(countOf(record), before);
});

test("a retrospective not held is refused before a name that does not fit, and before a list with a finding twice", () => {
	const record = recordWithKindAndNoneUnderWay();
	const twice = { item: "AP-1", number: 1, kind: 1 };

	assertRefused(
		record,
		() => makeKind(record, "", { session: 2 }),
		HELD_BY_1_NOT_2,
	);
	assertRefused(record, () => sort(record, [twice, twice], 2), HELD_BY_1_NOT_2);
	assertRefused(
		record,
		() => sort(record, [{ item: "AP-9", number: 1, kind: 9 }], 2),
		HELD_BY_1_NOT_2,
	);
});

test("a name that is taken is refused with nothing added", () => {
	const record = recordUnderWay();
	makeKind(record, "one");

	assertRefused(
		record,
		() => makeKind(record, "one"),
		`Kind 1 is named "one" already: sort the findings under it, or choose another name.`,
	);
});

// Sorting

test("a sorting of three findings of two work items adds one findings-sorted, in the order of the list", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	rejectedFinding(record, "AP-1");
	fault(record, "AP-2");
	makeKind(record, "a rule with a gap");
	makeKind(record, "a test that cannot fail");
	const before = countOf(record);
	const findings = [
		{ item: "AP-2", number: 1, kind: 2 },
		{ item: "AP-1", number: 2, kind: 1 },
		{ item: "AP-1", number: 1, kind: 1 },
	];

	const sorting = sort(record, findings);

	assert.deepEqual(sorting, { sorted: 3, unchanged: 0 });
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "findings-sorted", actor: bySession(1), details: { findings } },
	]);
	assert.deepEqual(countsOf(record), [
		{
			number: 1,
			name: "a rule with a gap",
			faultsCaught: 1,
			findingsRejected: 1,
		},
		{
			number: 2,
			name: "a test that cannot fail",
			faultsCaught: 1,
			findingsRejected: 0,
		},
	]);
});

// AP-1 has the fault 1, the withdrawn fault 2 and the finding for later 3. AP
// has the kind 1; XY has the kinds 1 and 2. XY-1 has a fault.
function recordForEntryRefusals(): Setup {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	record.findings.withdraw({ item: "AP-1", number: 2 }, api);
	forLaterFinding(record, "AP-1");
	makeKind(record, "a rule with a gap");
	fault(record, "XY-1");
	record.retrospectives.start({ project: "XY", session: 1 });
	for (const name of ["one", "two"]) {
		record.retrospectives.makeKind({
			project: "XY",
			session: 1,
			name,
			belongs: "What belongs here.",
		});
	}
	return record;
}

const ENTRY_REFUSALS: ReadonlyArray<readonly [string, Entry, string]> = [
	[
		"a work item of another project",
		{ item: "XY-1", number: 1, kind: 1 },
		"There is no work item XY-1: list the project's work items.",
	],
	[
		"a work item that does not exist",
		{ item: "AP-9", number: 1, kind: 1 },
		"There is no work item AP-9: list the project's work items.",
	],
	[
		"a finding the work item does not have",
		{ item: "AP-1", number: 4, kind: 1 },
		"Work item AP-1 has no finding 4: read the work item for the numbers of its findings.",
	],
	[
		"a withdrawn finding",
		{ item: "AP-1", number: 2, kind: 1 },
		"Finding 2 of work item AP-1 is withdrawn: it is taken as never recorded, so record a new finding if one is needed.",
	],
	[
		"a finding for later",
		{ item: "AP-1", number: 3, kind: 1 },
		"Finding 3 of work item AP-1 is for later: only a fault or a rejected finding is sorted.",
	],
	[
		"a kind only another project has",
		{ item: "AP-2", number: 2, kind: 2 },
		"There is no kind 2 in project AP: make the kind first, or read the retrospective for the kinds.",
	],
	[
		"a kind that does not exist",
		{ item: "AP-2", number: 2, kind: 9 },
		"There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.",
	],
];

for (const [what, entry, line] of ENTRY_REFUSALS) {
	test(`a sorting with ${what} as its third entry is refused, and records none of it`, () => {
		const record = recordForEntryRefusals();
		fault(record, "AP-2");
		fault(record, "AP-2");
		const fitting = [
			{ item: "AP-1", number: 1, kind: 1 },
			{ item: "AP-2", number: 1, kind: 1 },
		];

		assertRefused(record, () => sort(record, [...fitting, entry]), line);
		assert.deepEqual(unsortedOf(record).findings, [
			"AP-1/1",
			"AP-2/1",
			"AP-2/2",
		]);
	});
}

test("of two entries refused, the first in the list is named", () => {
	const record = recordForEntryRefusals();

	assertRefused(
		record,
		() =>
			sort(record, [
				{ item: "AP-1", number: 1, kind: 9 },
				{ item: "AP-9", number: 1, kind: 1 },
			]),
		"There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.",
	);
});

test("within an entry, the finding is judged before the kind", () => {
	const record = recordForEntryRefusals();

	assertRefused(
		record,
		() => sort(record, [{ item: "AP-1", number: 4, kind: 9 }]),
		"Work item AP-1 has no finding 4: read the work item for the numbers of its findings.",
	);
});

test("the same finding twice is refused before an entry that is refused later in the list", () => {
	const record = recordForEntryRefusals();

	assertRefused(
		record,
		() =>
			sort(record, [
				{ item: "AP-1", number: 9, kind: 1 },
				{ item: "AP-1", number: 1, kind: 1 },
				{ item: "AP-1", number: 1, kind: 9 },
			]),
		"Finding 1 of work item AP-1 is in the list twice: list each finding once.",
	);
});

test("a finding sorted again holds its later kind, and the counts move with it", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	makeKind(record, "two");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	const sorting = sort(record, [{ item: "AP-1", number: 1, kind: 2 }]);

	assert.deepEqual(sorting, { sorted: 1, unchanged: 0 });
	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 0, findingsRejected: 0 },
		{ number: 2, name: "two", faultsCaught: 1, findingsRejected: 0 },
	]);
});

test("an entry already under its kind is left out of the event", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	makeKind(record, "one");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);
	const before = countOf(record);

	const sorting = sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 1 },
	]);

	assert.deepEqual(sorting, { sorted: 1, unchanged: 1 });
	assert.deepEqual(eventsAfter(record, before), [
		{
			kind: "findings-sorted",
			actor: bySession(1),
			details: { findings: [{ item: "AP-1", number: 2, kind: 1 }] },
		},
	]);
});

test("a sorting whose every entry is already under its kind adds nothing", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	makeKind(record, "one");
	sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 1 },
	]);
	const before = countOf(record);

	const sorting = sort(record, [
		{ item: "AP-1", number: 2, kind: 1 },
		{ item: "AP-1", number: 1, kind: 1 },
	]);

	assert.deepEqual(sorting, { sorted: 0, unchanged: 2 });
	assert.equal(countOf(record), before);
});

test("a fault rejected after it was sorted counts as rejected under its kind", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	record.findings.reject({ item: "AP-1", number: 1 }, api);

	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 0, findingsRejected: 1 },
	]);
	assert.deepEqual(unsortedOf(record), { findings: [], rest: 0 });
});

test("a finding withdrawn after it was sorted leaves the counts and the list", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	rejectedFinding(record, "AP-1");
	makeKind(record, "one");
	sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 1 },
	]);

	record.findings.withdraw({ item: "AP-1", number: 1 }, api);
	record.findings.withdraw({ item: "AP-1", number: 2 }, api);

	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 0, findingsRejected: 0 },
	]);
	assert.deepEqual(unsortedOf(record), { findings: [], rest: 0 });
});

test("a kind made in a retrospective now closed is sorted into by the next one", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	record.claims.finish({ item: "AP-3", session: 1 });
	record.retrospectives.start({ project: "AP", session: 2 });

	sort(record, [{ item: "AP-1", number: 1, kind: 1 }], 2);

	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 1, findingsRejected: 0 },
	]);
});

// The findings under no kind

test("with no finding and no kind, the reading has none of either", () => {
	const record = recordWithSessions();

	assert.deepEqual(record.retrospectives.getKinds("AP"), []);
	assert.deepEqual(record.retrospectives.getUnsorted("AP"), {
		findings: [],
		rest: 0,
	});
});

test("the findings under no kind are those of every work item, oldest first, with no finding for later and no withdrawn one", () => {
	const record = recordUnderWay();
	fault(record, "AP-2");
	fault(record, "AP-1");
	forLaterFinding(record, "AP-1");
	fault(record, "AP-1");
	record.findings.withdraw({ item: "AP-1", number: 3 }, api);
	rejectedFinding(record, "AP-3");
	fault(record, "AP-2");
	// AP-1 is done and AP-2 archived.
	record.claims.begin({ item: "AP-1", session: 2 });
	record.claims.finish({ item: "AP-1", session: 2 });
	record.archive.archiveWorkItem("AP-2", api);

	assert.deepEqual(unsortedOf(record), {
		findings: ["AP-2/1", "AP-1/1", "AP-3/1", "AP-2/2"],
		rest: 0,
	});
});

test("an open work item's findings are under no kind too", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");

	assert.equal(record.workItems.get("AP-1").status, "open");
	assert.deepEqual(unsortedOf(record).findings, ["AP-1/1"]);
});

test("a finding sorted leaves the findings under no kind, and one recorded after a sorting is under none", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	makeKind(record, "one");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);
	fault(record, "AP-1");

	assert.deepEqual(unsortedOf(record).findings, ["AP-1/2", "AP-1/3"]);
});

test("201 findings give the oldest 200 and 1 more; once those are sorted, the 201st is listed", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 201; count++) {
		fault(record, "AP-1", `Fault ${count + 1}.`);
	}
	makeKind(record, "one");

	const first = record.retrospectives.getUnsorted("AP");
	assert.equal(first.findings.length, 200);
	assert.equal(first.findings[0]?.number, 1);
	assert.equal(first.findings[199]?.number, 200);
	assert.equal(first.rest, 1);

	sort(
		record,
		first.findings.map(({ item, number }) => ({ item, number, kind: 1 })),
	);

	assert.deepEqual(unsortedOf(record), { findings: ["AP-1/201"], rest: 0 });
	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 200, findingsRejected: 0 },
	]);
});

test("two findings of one moment are listed in the order recorded", () => {
	const record = recordUnderWay();
	fault(record, "AP-2");
	fault(record, "AP-1");
	fault(record, "AP-2");

	assert.deepEqual(unsortedOf(record).findings, ["AP-2/1", "AP-1/1", "AP-2/2"]);
});

test("a fault and a rejected finding under no kind, key by key", () => {
	const record = recordUnderWay();
	record.atMinute(7);
	record.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			foundByRun: "run-1",
			text: "The refusal's status is not named.",
			countsAgainst: "developer",
			countsAgainstRun: "run-2",
		},
		api,
	);
	rejectedFinding(record, "AP-1", "The page has no title.");

	const { findings } = record.retrospectives.getUnsorted("AP");

	assert.deepEqual(
		findings.map(({ at, ...finding }) => ({ ...finding, at: at.toString() })),
		[
			{
				item: "AP-1",
				number: 1,
				at: noon.add({ minutes: 7 }).toString(),
				foundBy: "reviewer",
				text: "The refusal's status is not named.",
				countsAgainst: "developer",
			},
			{
				item: "AP-1",
				number: 2,
				at: noon.add({ minutes: 7 }).toString(),
				foundBy: "tester",
				text: "The page has no title.",
				rejected: true,
			},
		],
	);
});

test("each project reads its own kinds and its own findings", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "XY-1");
	makeKind(record, "one");

	assert.deepEqual(record.retrospectives.getKinds("XY"), []);
	assert.deepEqual(unsortedOf(record, "XY").findings, ["XY-1/1"]);
	assert.deepEqual(unsortedOf(record).findings, ["AP-1/1"]);
});

test("reading the kinds or the findings of a project that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.throws(
		() => record.retrospectives.getKinds("QQ"),
		UnknownProjectError,
	);
	assert.throws(
		() => record.retrospectives.getUnsorted("QQ"),
		UnknownProjectError,
	);
});

// Where the two events are not read

test("kind-created and findings-sorted are in no work item's history, and kind-created is no entry of the feed", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	const historyBefore = record.workItems.getHistory("AP-1").length;
	const feedBefore = record.activityFeed.getOf("AP").length;

	makeKind(record, "one");
	assert.equal(record.activityFeed.getOf("AP").length, feedBefore);
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	const kinds = record.log
		.getEvents("AP")
		.map((event: RecordedEvent) => event.kind)
		.slice(-2);
	assert.deepEqual(kinds, ["kind-created", "findings-sorted"]);
	assert.equal(record.workItems.getHistory("AP-1").length, historyBefore);
	assert.equal(record.workItems.getHistory("AP-3").length, 2);
	assert.equal(record.activityFeed.getOf("AP").length, feedBefore + 1);
});

// The feed's line for a sorting (AP-128)

test("a sorting of three findings under two kinds is one entry of the feed, with its counts", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	rejectedFinding(record, "AP-2");
	makeKind(record, "one");
	makeKind(record, "two");
	record.atMinute(5);

	sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 2 },
		{ item: "AP-2", number: 1, kind: 1 },
	]);

	const [entry] = record.activityFeed.getOf("AP");
	assert.deepEqual(
		{ ...entry, at: entry?.at.toString() },
		{
			at: noon.add({ minutes: 5 }).toString(),
			what: "findings-sorted",
			session: 1,
			findingCount: 3,
			kindCount: 2,
		},
	);
});

test("a sorting of three findings under one kind counts one kind, and one of one counts one", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	fault(record, "AP-2");
	fault(record, "AP-2");
	makeKind(record, "one");

	sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 1 },
		{ item: "AP-2", number: 1, kind: 1 },
	]);
	const [three] = record.activityFeed.getOf("AP");
	assert.deepEqual(withoutTime(three), {
		what: "findings-sorted",
		session: 1,
		findingCount: 3,
		kindCount: 1,
	});

	sort(record, [{ item: "AP-2", number: 2, kind: 1 }]);
	const [one] = record.activityFeed.getOf("AP");
	assert.deepEqual(withoutTime(one), {
		what: "findings-sorted",
		session: 1,
		findingCount: 1,
		kindCount: 1,
	});
});

// A feed entry without its time, to compare the rest key by key.
function withoutTime(entry: object | undefined): object {
	assert.ok(entry !== undefined);
	const { at: _at, ...rest } = entry as { at: unknown };
	return rest;
}

test("the entry counts only the findings that changed kind, as the event has them", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	fault(record, "AP-1");
	makeKind(record, "one");
	makeKind(record, "two");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	sort(record, [
		{ item: "AP-1", number: 1, kind: 1 },
		{ item: "AP-1", number: 2, kind: 2 },
	]);

	const [entry] = record.activityFeed.getOf("AP");
	assert.equal(entry?.findingCount, 1);
	assert.equal(entry?.kindCount, 1);
});

test("a sorting that changes nothing adds no entry to the feed", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);
	const feedBefore = record.activityFeed.getOf("AP").length;

	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	assert.equal(record.activityFeed.getOf("AP").length, feedBefore);
});

test("the sorting's entry is one of the feed's 50, and pushes the oldest out", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	for (let count = 0; count < 60; count++) {
		record.notes.add({ item: "AP-2", text: `Note ${count}.` }, api);
	}
	const oldestBefore = record.activityFeed.getOf("AP").at(-1);

	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	const feed = record.activityFeed.getOf("AP");
	assert.equal(feed.length, 50);
	assert.equal(feed[0]?.what, "findings-sorted");
	assert.equal(feed.at(-1)?.text, "Note 11.");
	assert.notEqual(feed.at(-1)?.text, oldestBefore?.text);
});

test("the sorting's entry is of its project alone", () => {
	const record = recordUnderWay();
	fault(record, "AP-1");
	makeKind(record, "one");
	const otherBefore = record.activityFeed.getOf("XY").length;

	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	assert.equal(record.activityFeed.getOf("XY").length, otherBefore);
});

test("a finding for later rejected afterwards is sorted, and counts as rejected", () => {
	const record = recordUnderWay();
	forLaterFinding(record, "AP-1");
	record.findings.reject({ item: "AP-1", number: 1 }, api);
	makeKind(record, "one");
	assert.deepEqual(unsortedOf(record).findings, ["AP-1/1"]);

	sort(record, [{ item: "AP-1", number: 1, kind: 1 }]);

	assert.deepEqual(countsOf(record), [
		{ number: 1, name: "one", faultsCaught: 0, findingsRejected: 1 },
	]);
	assert.deepEqual(unsortedOf(record), { findings: [], rest: 0 });
});
