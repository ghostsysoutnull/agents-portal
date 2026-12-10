import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";

// The rules are in docs/design/retrospective.md, "Suggestions, their states
// and their figure (AP-126)".

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

type Setup = PortalRecord & {
	readonly atMinute: (minutes: number) => void;
};

// The projects AP and XY, with no work item. AP has the sessions 1, 2 and 3,
// XY the session 1. Every session opened at noon, and the clock stays there
// unless a test moves it.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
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

// Session 1 starts retrospective 1 of AP, whose work item is AP-1, and makes
// the kinds 1, "one", and 2, "two".
function recordUnderWay(): Setup {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	for (const name of ["one", "two"]) {
		record.retrospectives.makeKind({
			project: "AP",
			session: 1,
			name,
			belongs: "What belongs here.",
		});
	}
	return record;
}

function bySession(session: number): Actor {
	return { kind: "session", session };
}

function countOf(record: PortalRecord, project = "AP"): number {
	return record.log.getEvents(project).length;
}

function eventsAfter(record: PortalRecord, count: number): readonly object[] {
	return record.log
		.getEvents("AP")
		.slice(count)
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

function suggest(
	record: PortalRecord,
	{ text = "Change a rule.", kind = 1, session = 1 } = {},
) {
	return record.retrospectives.suggest({ project: "AP", session, text, kind });
}

type StateCall = {
	readonly suggestion: number;
	readonly state: "in-effect" | "helped" | "withdrawn";
	readonly commit?: string;
	readonly why?: string;
	readonly session?: number;
};

function setState(record: PortalRecord, call: StateCall) {
	const { session = 1, ...rest } = call;
	return record.retrospectives.setState({ project: "AP", session, ...rest });
}

function putIntoEffect(record: PortalRecord, suggestion: number) {
	return setState(record, { suggestion, state: "in-effect", commit: COMMIT });
}

function judge(
	record: PortalRecord,
	suggestion: number,
	state: "helped" | "withdrawn",
) {
	return setState(record, { suggestion, state, why: "The figure said so." });
}

// A new task that session 2 creates and claims at once, with so many faults,
// then finishes. Answers its id.
function doneTask(record: PortalRecord, faults = 0): string {
	const item = startedTask(record);
	addFaults(record, item, faults);
	record.claims.finish({ item, session: 2 });
	return item;
}

function startedTask(record: PortalRecord, session = 2): string {
	return record.claims.beginOnNewItem(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		session,
	);
}

function addFaults(record: PortalRecord, item: string, count: number): void {
	for (let added = 0; added < count; added++) {
		record.findings.record(
			{ item, foundBy: "reviewer", text: "A fault.", countsAgainst: "main" },
			api,
		);
	}
}

// Session 1, which holds the retrospective, sorts every finding under no kind
// into the kind.
function sortAll(record: PortalRecord, kind = 1): void {
	const { findings } = record.retrospectives.getUnsorted("AP");
	if (findings.length > 0) {
		record.retrospectives.sort({
			project: "AP",
			session: 1,
			findings: findings.map(({ item, number }) => ({ item, number, kind })),
		});
	}
}

function figureOf(record: PortalRecord, suggestion = 1) {
	return record.retrospectives
		.getSuggestions("AP")
		.find(({ number }) => number === suggestion)?.figure;
}

// Asserts that the call is refused with the line, and adds no event.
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

// Session 1 closes the retrospective it holds and starts the next one.
function nextRetrospective(record: PortalRecord): void {
	const underWay = record.retrospectives.getAll("AP").at(-1);
	assert.ok(underWay !== undefined);
	record.claims.finish({ item: underWay.item, session: 1 });
	record.retrospectives.start({ project: "AP", session: 1 });
}

function stateEventsAfter(record: PortalRecord, count: number) {
	return eventsAfter(record, count).filter(
		(event) => "kind" in event && event.kind === "suggestion-state-set",
	);
}

// Making a suggestion

test("suggestions are numbered from 1, each with its suggestion-made by the session", () => {
	const record = recordUnderWay();
	const before = countOf(record);

	const first = suggest(record, {
		text: "The brief says what a missing field gets.",
	});
	const second = suggest(record, { kind: 2 });

	assert.deepEqual(first, {
		number: 1,
		retrospective: 1,
		kind: 1,
		text: "The brief says what a missing field gets.",
		state: "made",
	});
	assert.equal(second.number, 2);
	assert.deepEqual(eventsAfter(record, before), [
		{
			kind: "suggestion-made",
			actor: bySession(1),
			details: {
				suggestion: 1,
				retrospective: 1,
				kind: 1,
				text: "The brief says what a missing field gets.",
			},
		},
		{
			kind: "suggestion-made",
			actor: bySession(1),
			details: {
				suggestion: 2,
				retrospective: 1,
				kind: 2,
				text: "Change a rule.",
			},
		},
	]);
});

const FOURTH =
	"Retrospective 1 has made 3 suggestions already, the most one retrospective makes.";

test("a retrospective makes at most three suggestions", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}

	assertRefused(record, () => suggest(record), FOURTH);
});

test("a withdrawn suggestion still counts among the three", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}
	judge(record, 2, "withdrawn");

	assertRefused(record, () => suggest(record), FOURTH);
});

test("the next retrospective makes three more, numbered on from the project's", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}
	record.claims.finish({ item: "AP-1", session: 1 });
	record.retrospectives.start({ project: "AP", session: 2 });

	const numbers = [0, 1, 2].map(() => suggest(record, { session: 2 }));

	assert.deepEqual(
		numbers.map(({ number, retrospective }) => [number, retrospective]),
		[
			[4, 2],
			[5, 2],
			[6, 2],
		],
	);
});

test("the session that took the retrospective over makes the rest of its three", () => {
	const record = recordUnderWay();
	suggest(record);
	suggest(record);
	startedTask(record, 1);
	record.retrospectives.start({ project: "AP", session: 2 });

	suggest(record, { session: 2 });

	assertRefused(record, () => suggest(record, { session: 2 }), FOURTH);
});

test("each project numbers its own suggestions", () => {
	const record = recordUnderWay();
	suggest(record);
	suggest(record);
	record.retrospectives.start({ project: "XY", session: 1 });
	record.retrospectives.makeKind({
		project: "XY",
		session: 1,
		name: "one",
		belongs: "What belongs here.",
	});

	const suggestion = record.retrospectives.suggest({
		project: "XY",
		session: 1,
		text: "Change a rule.",
		kind: 1,
	});

	assert.equal(suggestion.number, 1);
	assert.equal(record.retrospectives.getSuggestions("AP").length, 2);
});

const TEXT_PROBLEMS: ReadonlyArray<readonly [string, string]> = [
	["", "it is empty"],
	["t".repeat(501), "it is 501 characters long and the limit is 500"],
	["One line.\nTwo lines.", "it has a line break"],
];

for (const [text, problem] of TEXT_PROBLEMS) {
	test(`a text that breaks a rule is refused: ${problem}`, () => {
		const record = recordUnderWay();

		assertRefused(
			record,
			() => suggest(record, { text }),
			`The suggestion's "text" does not fit: ${problem}. Fix it and make the suggestion again.`,
		);
	});
}

test("a text of 500 characters, with a space at an edge, is made", () => {
	const record = recordUnderWay();

	const suggestion = suggest(record, { text: ` ${"t".repeat(499)}` });

	assert.equal(suggestion.text.length, 500);
});

const NO_KIND_9 =
	"There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.";

test("a kind the project does not have is refused, and so is one only XY has", () => {
	const record = recordUnderWay();
	record.retrospectives.start({ project: "XY", session: 1 });
	for (const name of ["one", "two", "three"]) {
		record.retrospectives.makeKind({
			project: "XY",
			session: 1,
			name,
			belongs: "What belongs here.",
		});
	}

	assertRefused(record, () => suggest(record, { kind: 9 }), NO_KIND_9);
	assertRefused(
		record,
		() => suggest(record, { kind: 3 }),
		"There is no kind 3 in project AP: make the kind first, or read the retrospective for the kinds.",
	);
});

test("a text that does not fit is refused before an unknown kind, and an unknown kind before the fourth", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}

	assertRefused(
		record,
		() => suggest(record, { text: "", kind: 9 }),
		`The suggestion's "text" does not fit: it is empty. Fix it and make the suggestion again.`,
	);
	assertRefused(record, () => suggest(record, { kind: 9 }), NO_KIND_9);
});

// Who may write

const NONE_UNDER_WAY =
	"No retrospective is under way in project AP: start one first.";

// Session 1 holds retrospective 1, AP-1, which made suggestion 1.
function recordWithSuggestion(): Setup {
	const record = recordUnderWay();
	suggest(record);
	return record;
}

function writesBy(record: Setup, session: number) {
	return [
		() => suggest(record, { session }),
		() =>
			setState(record, {
				suggestion: 1,
				state: "in-effect",
				commit: COMMIT,
				session,
			}),
	];
}

test("both writes are refused when the newest retrospective is closed", () => {
	const record = recordWithSuggestion();
	record.claims.finish({ item: "AP-1", session: 1 });

	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused when the newest retrospective is archived", () => {
	const record = recordWithSuggestion();
	startedTask(record, 1);
	record.archive.archiveWorkItem("AP-1", api);

	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused when the project has no retrospective", () => {
	const record = recordWithSessions();

	for (const write of writesBy(record, 1)) {
		assertRefused(record, write, NONE_UNDER_WAY);
	}
});

test("both writes are refused to a session while another session holds the retrospective", () => {
	const record = recordWithSuggestion();

	for (const write of writesBy(record, 2)) {
		assertRefused(
			record,
			write,
			"Session 2 does not hold retrospective 1, work item AP-1: session 1 holds it, so ask that session to finish or hand off.",
		);
	}
});

test("both writes are refused to a session while no session holds the retrospective", () => {
	const record = recordWithSuggestion();
	startedTask(record, 1);

	for (const write of writesBy(record, 2)) {
		assertRefused(
			record,
			write,
			"Session 2 does not hold retrospective 1, work item AP-1: start the retrospective to take it over.",
		);
	}
});

test("both writes in a project that does not exist, or by an unknown or ended session, are refused", () => {
	const record = recordWithSuggestion();
	const before = countOf(record);

	assert.throws(
		() =>
			record.retrospectives.suggest({
				project: "QQ",
				session: 1,
				text: "Change a rule.",
				kind: 1,
			}),
		UnknownProjectError,
	);
	assert.throws(
		() =>
			record.retrospectives.setState({
				project: "QQ",
				session: 1,
				suggestion: 1,
				state: "withdrawn",
				why: "Not needed.",
			}),
		UnknownProjectError,
	);
	for (const write of writesBy(record, 9)) {
		assert.throws(write, UnknownSessionError);
	}
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});
	const afterHandoff = countOf(record);
	for (const write of writesBy(record, 1)) {
		assert.throws(write, SessionEndedError);
	}
	assert.ok(afterHandoff > before);
	assert.equal(countOf(record), afterHandoff);
});

test("a retrospective not held is refused before an unknown suggestion", () => {
	const record = recordWithSuggestion();

	assertRefused(
		record,
		() =>
			setState(record, {
				suggestion: 9,
				state: "withdrawn",
				why: "No.",
				session: 2,
			}),
		"Session 2 does not hold retrospective 1, work item AP-1: session 1 holds it, so ask that session to finish or hand off.",
	);
});

test("in the record alone, a dead session that held the retrospective is refused", () => {
	const record = recordWithSuggestion();
	record.atMinute(31);

	for (const write of writesBy(record, 1)) {
		assertRefused(
			record,
			write,
			"Session 1 does not hold retrospective 1, work item AP-1: start the retrospective to take it over.",
		);
	}
});

test("a retrospective not held is refused before a text that does not fit", () => {
	const record = recordWithSuggestion();

	assertRefused(
		record,
		() => suggest(record, { text: "", session: 2 }),
		"Session 2 does not hold retrospective 1, work item AP-1: session 1 holds it, so ask that session to finish or hand off.",
	);
});

// Setting a state

test("every allowed move is recorded, with its suggestion-state-set by the session", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}
	const before = countOf(record);

	const effect = putIntoEffect(record, 1);
	setState(record, { suggestion: 2, state: "withdrawn", why: "Not needed." });
	putIntoEffect(record, 3);
	nextRetrospective(record);
	setState(record, { suggestion: 1, state: "helped", why: "It fell." });
	setState(record, { suggestion: 1, state: "withdrawn", why: "It came back." });
	setState(record, {
		suggestion: 3,
		state: "withdrawn",
		why: "It did not help.",
	});

	assert.equal(effect.state, "in-effect");
	assert.equal(effect.commit, COMMIT);
	assert.deepEqual(stateEventsAfter(record, before), [
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 1, state: "in-effect", commit: COMMIT },
		},
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 2, state: "withdrawn", why: "Not needed." },
		},
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 3, state: "in-effect", commit: COMMIT },
		},
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 1, state: "helped", why: "It fell." },
		},
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 1, state: "withdrawn", why: "It came back." },
		},
		{
			kind: "suggestion-state-set",
			actor: bySession(1),
			details: { suggestion: 3, state: "withdrawn", why: "It did not help." },
		},
	]);
});

test("the retrospective that put a suggestion into effect does not judge it", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	const line =
		"Suggestion 1 was put into effect by retrospective 1, which is under way: a later retrospective judges it.";

	assertRefused(record, () => judge(record, 1, "helped"), line);
	assertRefused(record, () => judge(record, 1, "withdrawn"), line);
});

test("the retrospective that made a suggestion withdraws it before it is in effect", () => {
	const record = recordWithSuggestion();

	const withdrawn = judge(record, 1, "withdrawn");

	assert.equal(withdrawn.state, "withdrawn");
});

function moveLine(from: string, to: string): string {
	return `Suggestion 1 cannot go from ${from} to ${to}: made goes to in-effect or withdrawn, in-effect to helped or withdrawn, helped to withdrawn, and withdrawn is the end.`;
}

test("a made suggestion cannot be judged helped", () => {
	const record = recordWithSuggestion();

	assertRefused(
		record,
		() => judge(record, 1, "helped"),
		moveLine("made", "helped"),
	);
});

test("a suggestion in effect cannot be put into effect again", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);

	assertRefused(
		record,
		() => putIntoEffect(record, 1),
		moveLine("in-effect", "in-effect"),
	);
});

test("a helped suggestion cannot be put into effect, nor judged helped again", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	nextRetrospective(record);
	judge(record, 1, "helped");

	assertRefused(
		record,
		() => putIntoEffect(record, 1),
		moveLine("helped", "in-effect"),
	);
	assertRefused(
		record,
		() => judge(record, 1, "helped"),
		moveLine("helped", "helped"),
	);
});

test("a withdrawn suggestion is the end", () => {
	const record = recordWithSuggestion();
	judge(record, 1, "withdrawn");

	assertRefused(
		record,
		() => putIntoEffect(record, 1),
		moveLine("withdrawn", "in-effect"),
	);
	assertRefused(
		record,
		() => judge(record, 1, "helped"),
		moveLine("withdrawn", "helped"),
	);
	assertRefused(
		record,
		() => judge(record, 1, "withdrawn"),
		moveLine("withdrawn", "withdrawn"),
	);
});

test("an unknown suggestion is refused", () => {
	const record = recordWithSuggestion();

	assertRefused(
		record,
		() => putIntoEffect(record, 2),
		"There is no suggestion 2 in project AP: read the retrospective for the suggestions.",
	);
});

const WHY_PROBLEMS: ReadonlyArray<readonly [string, string]> = [
	["", "it is empty"],
	["w".repeat(501), "it is 501 characters long and the limit is 500"],
	["One.\nTwo.", "it has a line break"],
];

for (const [why, problem] of WHY_PROBLEMS) {
	test(`a why that breaks a rule is refused: ${problem}`, () => {
		const record = recordWithSuggestion();

		assertRefused(
			record,
			() => setState(record, { suggestion: 1, state: "withdrawn", why }),
			`The suggestion's "why" does not fit: ${problem}. Fix it and set the state again.`,
		);
	});
}

test("an unknown suggestion is refused before a why that does not fit, and that before a move refused", () => {
	const record = recordWithSuggestion();

	assertRefused(
		record,
		() => setState(record, { suggestion: 2, state: "helped", why: "" }),
		"There is no suggestion 2 in project AP: read the retrospective for the suggestions.",
	);
	assertRefused(
		record,
		() => setState(record, { suggestion: 1, state: "helped", why: "" }),
		`The suggestion's "why" does not fit: it is empty. Fix it and set the state again.`,
	);
});

test("a why that does not fit is refused before a judgement by the retrospective that put it into effect", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);

	assertRefused(
		record,
		() => setState(record, { suggestion: 1, state: "helped", why: "" }),
		`The suggestion's "why" does not fit: it is empty. Fix it and set the state again.`,
	);
});

test("a suggestion of an older retrospective is judged by a later one", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.retrospectives.start({ project: "AP", session: 2 });

	const judged = setState(record, {
		suggestion: 1,
		state: "helped",
		why: "It fell.",
		session: 2,
	});

	assert.equal(judged.state, "helped");
	assert.equal(judged.retrospective, 1);
});

// The reading

test("the suggestions read in the order of their numbers, key by key", () => {
	const record = recordUnderWay();
	suggest(record, { text: "First." });
	suggest(record, { text: "Second.", kind: 2 });
	suggest(record, { text: "Third." });
	putIntoEffect(record, 1);
	putIntoEffect(record, 2);
	judge(record, 3, "withdrawn");
	nextRetrospective(record);
	judge(record, 2, "helped");

	const suggestions = record.retrospectives.getSuggestions("AP");

	const none = {
		before: { workItems: 0, findings: 0 },
		after: { workItems: 0, findings: 0, unsorted: 0 },
	};
	assert.deepEqual(suggestions, [
		{
			number: 1,
			retrospective: 1,
			kind: 1,
			kindName: "one",
			text: "First.",
			state: "in-effect",
			commit: COMMIT,
			figure: none,
		},
		{
			number: 2,
			retrospective: 1,
			kind: 2,
			kindName: "two",
			text: "Second.",
			state: "helped",
			commit: COMMIT,
			why: "The figure said so.",
			figure: none,
			figureJudged: none,
		},
		{
			number: 3,
			retrospective: 1,
			kind: 1,
			kindName: "one",
			text: "Third.",
			state: "withdrawn",
			why: "The figure said so.",
		},
	]);
});

test("a project with no suggestion reads none, and one that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.deepEqual(record.retrospectives.getSuggestions("AP"), []);
	assert.throws(
		() => record.retrospectives.getSuggestions("QQ"),
		UnknownProjectError,
	);
});

test("why is the newest one given", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	nextRetrospective(record);
	setState(record, { suggestion: 1, state: "helped", why: "It fell." });
	setState(record, { suggestion: 1, state: "withdrawn", why: "It came back." });

	const [suggestion] = record.retrospectives.getSuggestions("AP");

	assert.equal(suggestion?.why, "It came back.");
	assert.equal(suggestion?.commit, COMMIT);
});

// The figure

test("before counts the findings under the kind on the last 10 work items finished before it took effect", () => {
	const record = recordWithSuggestion();
	doneTask(record, 5);
	doneTask(record, 5);
	for (let count = 0; count < 10; count++) {
		doneTask(record, 1);
	}
	sortAll(record);

	putIntoEffect(record, 1);

	assert.deepEqual(figureOf(record), {
		before: { workItems: 10, findings: 10 },
		after: { workItems: 0, findings: 0, unsorted: 0 },
	});
});

test("a retrospective's work item among the last finished is left out before the 10 are taken", () => {
	const record = recordWithSuggestion();
	doneTask(record, 5);
	for (let count = 0; count < 10; count++) {
		doneTask(record, 1);
	}
	sortAll(record);
	nextRetrospective(record);

	putIntoEffect(record, 1);

	assert.deepEqual(figureOf(record)?.before, { workItems: 10, findings: 10 });
});

test("before counts every work item when fewer than 10 were finished", () => {
	const record = recordWithSuggestion();
	doneTask(record, 2);
	doneTask(record, 1);
	doneTask(record, 0);
	sortAll(record);

	putIntoEffect(record, 1);

	assert.deepEqual(figureOf(record)?.before, { workItems: 3, findings: 3 });
});

test("the findings under the suggestion's kind count, faults and rejected alike, and no other kind's", () => {
	const record = recordWithSuggestion();
	const item = startedTask(record);
	addFaults(record, item, 3);
	record.findings.record(
		{ item, foundBy: "tester", text: "Not real.", rejected: true },
		api,
	);
	record.claims.finish({ item, session: 2 });
	record.retrospectives.sort({
		project: "AP",
		session: 1,
		findings: [
			{ item, number: 1, kind: 1 },
			{ item, number: 2, kind: 2 },
			{ item, number: 4, kind: 1 },
		],
	});

	putIntoEffect(record, 1);

	assert.deepEqual(figureOf(record)?.before, { workItems: 1, findings: 2 });
});

test("after counts the work items claimed and finished after it took effect, and not one claimed before", () => {
	const record = recordWithSuggestion();
	const claimedBefore = startedTask(record, 3);
	putIntoEffect(record, 1);
	addFaults(record, claimedBefore, 4);
	record.claims.finish({ item: claimedBefore, session: 3 });
	doneTask(record, 2);
	doneTask(record, 1);
	startedTask(record);
	sortAll(record);

	assert.deepEqual(figureOf(record), {
		before: { workItems: 0, findings: 0 },
		after: { workItems: 2, findings: 3, unsorted: 0 },
	});
});

test("a work item created before it took effect and first claimed after is in after", () => {
	const record = recordWithSuggestion();
	const item = record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	putIntoEffect(record, 1);
	record.claims.begin({ item, session: 2 });
	record.claims.finish({ item, session: 2 });

	assert.equal(figureOf(record)?.after.workItems, 1);
});

test("a defect counts as any work item", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	const item = record.claims.beginOnNewItem(
		{ project: "AP", kind: "defect", title: "A defect", description: "" },
		2,
	);
	record.claims.finish({ item, session: 2, cause: "unknown" });

	assert.equal(figureOf(record)?.after.workItems, 1);
});

test("a work item first claimed before it took effect, then claimed again after, is in neither part", () => {
	const record = recordWithSuggestion();
	const item = startedTask(record, 3);
	startedTask(record, 3);
	putIntoEffect(record, 1);
	record.claims.begin({ item, session: 2 });
	addFaults(record, item, 2);
	record.claims.finish({ item, session: 2 });
	sortAll(record);

	assert.deepEqual(figureOf(record)?.after, {
		workItems: 0,
		findings: 0,
		unsorted: 0,
	});
});

test("after counts the findings under no kind on its work items, and none of the others", () => {
	const record = recordWithSuggestion();
	doneTask(record, 2);
	putIntoEffect(record, 1);
	doneTask(record, 3);

	assert.deepEqual(figureOf(record), {
		before: { workItems: 1, findings: 0 },
		after: { workItems: 1, findings: 0, unsorted: 3 },
	});
});

test("a finding sorted later moves the figure", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 3);
	assert.deepEqual(figureOf(record)?.after, {
		workItems: 1,
		findings: 0,
		unsorted: 3,
	});

	sortAll(record);

	assert.deepEqual(figureOf(record)?.after, {
		workItems: 1,
		findings: 3,
		unsorted: 0,
	});
});

test("the work items of every retrospective are in neither part", () => {
	const record = recordWithSuggestion();
	addFaults(record, "AP-1", 2);
	doneTask(record, 0);
	sortAll(record);
	putIntoEffect(record, 1);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.retrospectives.start({ project: "AP", session: 2 });
	addFaults(record, "AP-3", 1);
	record.claims.finish({ item: "AP-3", session: 2 });

	assert.deepEqual(figureOf(record), {
		before: { workItems: 1, findings: 0 },
		after: { workItems: 0, findings: 0, unsorted: 0 },
	});
});

// The figure as judged: docs/design/retrospective.md, "The figure as judged, in
// the answers and the agents' text (AP-248)".

function judgedFigureOf(record: PortalRecord, suggestion = 1) {
	return record.retrospectives
		.getSuggestions("AP")
		.find(({ number }) => number === suggestion)?.figureJudged;
}

test("a suggestion withdrawn after it was in effect has its figure as judged, and no figure now", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 1);
	nextRetrospective(record);
	judge(record, 1, "withdrawn");
	doneTask(record, 1);

	assert.equal(figureOf(record), undefined);
	assert.deepEqual(judgedFigureOf(record), {
		before: { workItems: 0, findings: 0 },
		after: { workItems: 1, findings: 0, unsorted: 1 },
	});
});

test("a helped suggestion has its figure as judged, which work finished later does not move", () => {
	const record = recordWithSuggestion();
	doneTask(record, 2);
	sortAll(record);
	putIntoEffect(record, 1);
	doneTask(record, 1);
	nextRetrospective(record);
	sortAll(record);
	judge(record, 1, "helped");
	doneTask(record, 3);
	sortAll(record);

	assert.deepEqual(judgedFigureOf(record), {
		before: { workItems: 1, findings: 2 },
		after: { workItems: 1, findings: 1, unsorted: 0 },
	});
	assert.deepEqual(figureOf(record), {
		before: { workItems: 1, findings: 2 },
		after: { workItems: 2, findings: 4, unsorted: 0 },
	});
});

test("a finding sorted after the judgement moves the figure now, and not the figure as judged", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 2);
	nextRetrospective(record);
	judge(record, 1, "helped");

	sortAll(record);

	assert.deepEqual(judgedFigureOf(record)?.after, {
		workItems: 1,
		findings: 0,
		unsorted: 2,
	});
	assert.deepEqual(figureOf(record)?.after, {
		workItems: 1,
		findings: 2,
		unsorted: 0,
	});
});

test("a finding sorted again or withdrawn after the judgement does not move the figure as judged", () => {
	const record = recordWithSuggestion();
	const before = doneTask(record, 2);
	sortAll(record);
	putIntoEffect(record, 1);
	const after = doneTask(record, 2);
	nextRetrospective(record);
	sortAll(record);
	judge(record, 1, "helped");

	record.retrospectives.sort({
		project: "AP",
		session: 1,
		findings: [{ item: before, number: 1, kind: 2 }],
	});
	record.findings.withdraw({ item: after, number: 1 }, bySession(1));

	assert.deepEqual(judgedFigureOf(record), {
		before: { workItems: 1, findings: 2 },
		after: { workItems: 1, findings: 2, unsorted: 0 },
	});
	assert.deepEqual(figureOf(record), {
		before: { workItems: 1, findings: 1 },
		after: { workItems: 1, findings: 1, unsorted: 0 },
	});
});

test("a suggestion judged twice has the figure of its newest judgement", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 0);
	nextRetrospective(record);
	judge(record, 1, "helped");
	assert.equal(judgedFigureOf(record)?.after.workItems, 1);
	doneTask(record, 0);

	judge(record, 1, "withdrawn");
	doneTask(record, 0);

	assert.equal(judgedFigureOf(record)?.after.workItems, 2);
	assert.equal(figureOf(record), undefined);
});

test("a suggestion judged after another one was read has its own figure as judged", () => {
	const record = recordWithSuggestion();
	suggest(record);
	putIntoEffect(record, 1);
	putIntoEffect(record, 2);
	doneTask(record, 0);
	nextRetrospective(record);
	judge(record, 1, "helped");
	assert.equal(judgedFigureOf(record, 1)?.after.workItems, 1);
	assert.equal(judgedFigureOf(record, 2), undefined);
	doneTask(record, 0);

	judge(record, 2, "helped");

	assert.equal(judgedFigureOf(record, 1)?.after.workItems, 1);
	assert.equal(judgedFigureOf(record, 2)?.after.workItems, 2);
});

test("a suggestion in effect, made, or withdrawn from made has no figure as judged", () => {
	const record = recordWithSuggestion();
	suggest(record);
	suggest(record);
	putIntoEffect(record, 1);
	judge(record, 2, "withdrawn");

	assert.equal(judgedFigureOf(record, 1), undefined);
	assert.equal(judgedFigureOf(record, 2), undefined);
	assert.equal(judgedFigureOf(record, 3), undefined);
	assert.equal(figureOf(record, 2), undefined);
});

test("a work item claimed after it took effect and finished after the judgement counts now, and not as judged", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	const item = startedTask(record);
	nextRetrospective(record);
	judge(record, 1, "helped");

	record.claims.finish({ item, session: 2 });

	assert.equal(judgedFigureOf(record)?.after.workItems, 0);
	assert.equal(figureOf(record)?.after.workItems, 1);
});

test("each judgement of one retrospective has the figure of that judgement, not the newest's", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 0);
	nextRetrospective(record);
	judge(record, 1, "helped");
	doneTask(record, 0);
	nextRetrospective(record);

	judge(record, 1, "withdrawn");

	const [helped] = record.retrospectiveDetails.getOf("AP", 2).judged;
	const [withdrawn] = record.retrospectiveDetails.getOf("AP", 3).judged;
	assert.equal(helped?.figure.after.workItems, 1);
	assert.equal(withdrawn?.figure.after.workItems, 2);
});

test("one retrospective and the reading have the same figure as judged", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 2);
	nextRetrospective(record);
	judge(record, 1, "helped");

	sortAll(record);

	const [judged] = record.retrospectiveDetails.getOf("AP", 2).judged;
	assert.deepEqual(judged?.figure, judgedFigureOf(record));
	assert.deepEqual(judged?.figure.after, {
		workItems: 1,
		findings: 0,
		unsorted: 2,
	});
});

test("a suggestion of the same number in another project has its own figure as judged", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 0);
	nextRetrospective(record);
	judge(record, 1, "helped");
	const inXy = { project: "XY", session: 1 };
	record.retrospectives.start(inXy);
	record.retrospectives.makeKind({ ...inXy, name: "one", belongs: "Here." });
	record.retrospectives.suggest({ ...inXy, text: "Change a rule.", kind: 1 });
	record.retrospectives.setState({
		...inXy,
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
	record.claims.finish({ item: "XY-1", session: 1 });
	record.retrospectives.start(inXy);

	record.retrospectives.setState({
		...inXy,
		suggestion: 1,
		state: "helped",
		why: "It helped.",
	});

	const [inXyJudged] = record.retrospectives.getSuggestions("XY");
	assert.equal(inXyJudged?.figureJudged?.after.workItems, 0);
	assert.equal(judgedFigureOf(record)?.after.workItems, 1);
});

// Guards KINDS_A_FIGURE_IS_READ_FROM of src/record/figures-as-judged.ts: read
// at the moment of the judgement, the figure as judged is the figure now. Each
// kind of event that moves a count is there: a finding withdrawn under the
// kind, one for later rejected since, a retrospective's work item among the
// last finished before, and a work item first claimed right after it took
// effect.
test("right after a helped judgement, the figure as judged equals the figure now", () => {
	const record = recordWithSuggestion();
	const later = createdTask(record, "Later");
	const before = startedTask(record);
	addFaults(record, before, 3);
	record.findings.record(
		{ item: before, foundBy: "tester", text: "Not real.", rejected: true },
		api,
	);
	record.findings.record(
		{ item: before, foundBy: "reviewer", text: "Later.", forLater: later },
		api,
	);
	record.findings.reject({ item: before, number: 5 }, api);
	addFaults(record, "AP-1", 1);
	sortInto(record, 2, [before, 1], [before, 2]);
	sortInto(record, 1, [before, 1], [before, 3], [before, 4], [before, 5]);
	sortInto(record, 1, ["AP-1", 1]);
	record.findings.withdraw({ item: before, number: 3 }, bySession(1));
	record.claims.finish({ item: before, session: 2 });
	const claimedBefore = startedTask(record, 3);
	const claimedAfter = createdTask(record, "Claimed after");
	nextRetrospective(record);
	putIntoEffect(record, 1);
	record.claims.begin({ item: claimedAfter, session: 2 });
	addFaults(record, claimedAfter, 1);
	record.claims.finish({ item: claimedAfter, session: 2 });
	addFaults(record, claimedBefore, 1);
	record.claims.finish({ item: claimedBefore, session: 3 });
	const defect = record.claims.beginOnNewItem(
		{ project: "AP", kind: "defect", title: "A defect", description: "" },
		2,
	);
	addFaults(record, defect, 2);
	record.claims.finish({ item: defect, session: 2, cause: "unknown" });
	const archived = createdTask(record, "Archived");
	addFaults(record, archived, 2);
	record.archive.archiveWorkItem(archived, api);
	sortInto(record, 1, [claimedAfter, 1], [defect, 1]);
	sortInto(record, 2, [archived, 1]);
	nextRetrospective(record);

	judge(record, 1, "helped");

	const [helped] = record.retrospectives.getSuggestions("AP");
	assert.deepEqual(helped?.figureJudged, helped?.figure);
	assert.deepEqual(helped?.figure, {
		before: { workItems: 1, findings: 3 },
		after: { workItems: 2, findings: 2, unsorted: 1 },
	});
});

function createdTask(record: PortalRecord, title: string): string {
	return record.workItems.create(
		{ project: "AP", kind: "task", title, description: "" },
		api,
	);
}

// Session 1 sorts the findings, each a work item and a number, into the kind.
function sortInto(
	record: PortalRecord,
	kind: number,
	...findings: ReadonlyArray<readonly [string, number]>
): void {
	record.retrospectives.sort({
		project: "AP",
		session: 1,
		findings: findings.map(([item, number]) => ({ item, number, kind })),
	});
}

test("a helped suggestion keeps counting after", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	doneTask(record, 0);
	nextRetrospective(record);
	judge(record, 1, "helped");
	doneTask(record, 0);

	assert.equal(figureOf(record)?.after.workItems, 2);
});

test("a suggestion withdrawn from made, or still made, has no figure", () => {
	const record = recordWithSuggestion();
	suggest(record);
	doneTask(record, 1);
	judge(record, 1, "withdrawn");

	assert.equal(figureOf(record, 1), undefined);
	assert.equal(figureOf(record, 2), undefined);
});

test("with every event at one moment, only the log's order tells before from after", () => {
	const record = recordWithSuggestion();
	doneTask(record, 1);
	doneTask(record, 1);
	putIntoEffect(record, 1);
	doneTask(record, 1);
	sortAll(record);

	assert.deepEqual(figureOf(record), {
		before: { workItems: 2, findings: 2 },
		after: { workItems: 1, findings: 1, unsorted: 0 },
	});
});

test("a work item finished by a handoff counts", () => {
	const record = recordWithSuggestion();
	putIntoEffect(record, 1);
	const item = startedTask(record, 3);
	record.handoffs.record({
		project: "AP",
		session: 3,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item }],
		itemsLeft: [],
	});

	assert.equal(figureOf(record)?.after.workItems, 1);
});

// The suggestions still watched, for the briefing

test("the suggestions in effect are watched, key by key", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record, { kind: 2 });
	}
	putIntoEffect(record, 1);
	putIntoEffect(record, 3);

	const watched = record.retrospectives.getSuggestionsWatched("AP");

	const figure = {
		before: { workItems: 0, findings: 0 },
		after: { workItems: 0, findings: 0, unsorted: 0 },
	};
	assert.deepEqual(watched, [
		{
			number: 1,
			retrospective: 1,
			kind: 2,
			kindName: "two",
			text: "Change a rule.",
			state: "in-effect",
			commit: COMMIT,
			figure,
		},
		{
			number: 3,
			retrospective: 1,
			kind: 2,
			kindName: "two",
			text: "Change a rule.",
			state: "in-effect",
			commit: COMMIT,
			figure,
		},
	]);
});

test("none is watched when every suggestion is made, helped or withdrawn", () => {
	const record = recordUnderWay();
	for (let count = 0; count < 3; count++) {
		suggest(record);
	}
	putIntoEffect(record, 1);
	judge(record, 2, "withdrawn");
	nextRetrospective(record);
	judge(record, 1, "helped");

	assert.deepEqual(record.retrospectives.getSuggestionsWatched("AP"), []);
});

// Where the two events are not read

test("suggestion-made and suggestion-state-set are in no work item's history, and each is an entry of the feed", () => {
	const record = recordUnderWay();
	const historyBefore = record.workItems.getHistory("AP-1").length;
	const feedBefore = record.activityFeed.getOf("AP").length;

	suggest(record);
	putIntoEffect(record, 1);

	const kinds = record.log
		.getEvents("AP")
		.map((event: RecordedEvent) => event.kind)
		.slice(-2);
	assert.deepEqual(kinds, ["suggestion-made", "suggestion-state-set"]);
	assert.equal(record.workItems.getHistory("AP-1").length, historyBefore);
	assert.equal(record.activityFeed.getOf("AP").length, feedBefore + 2);
});
