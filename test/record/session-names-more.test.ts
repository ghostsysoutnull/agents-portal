import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { WorkItemHeldError } from "../../src/record/work-item-held-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = PortalRecord & {
	readonly setTime: (instant: Temporal.Instant) => void;
	// The kinds of the events of the project AP from the count given on.
	readonly kindsAddedAfter: (count: number) => readonly string[];
	readonly eventCount: () => number;
};

// The project AP has the tasks AP-1 to AP-3, the slice 1 and the sessions 1
// and 2.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.slices.create(
		{ project: "AP", title: "You see a thing", description: "" },
		api,
	);
	for (const title of ["Task 1", "Task 2", "Task 3"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const eventCount = () => record.log.getEvents("AP").length;
	return {
		...record,
		setTime: (instant) => {
			now = instant;
		},
		kindsAddedAfter: (count) =>
			record.log
				.getEvents("AP")
				.slice(count)
				.map(({ kind }) => kind),
		eventCount,
	};
}

const newTask = {
	project: "AP",
	kind: "task",
	title: "Found on the way",
	description: "",
} as const;

test("a claim with a name on a new work item in a slice adds the placing before session-named", () => {
	const record = recordWithTwoSessions();
	const before = record.eventCount();

	record.claims.beginOnNewItem({ ...newTask, slice: 1 }, 1, "session names");

	assert.deepEqual(record.kindsAddedAfter(before), [
		"item-created",
		"item-placed",
		"session-named",
		"item-claimed",
	]);
});

test("a drafted claim on a new work item with a name holds session-named and adds nothing yet", () => {
	const record = recordWithTwoSessions();
	const before = record.eventCount();

	const { events } = record.claims.draftBeginOnNewItem(
		newTask,
		1,
		"session names",
	);

	assert.deepEqual(
		events.map(({ kind }) => kind),
		["item-created", "session-named", "item-claimed"],
	);
	assert.equal(record.eventCount(), before);
});

test("a drafted claim on a new work item with the name the session has holds no session-named", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 1, sessionName: "names" });

	const { events } = record.claims.draftBeginOnNewItem(newTask, 1, "names");

	assert.deepEqual(
		events.map(({ kind }) => kind),
		["item-created", "item-claimed"],
	);
});

// Each refusal, with what makes the claim refused.
const REFUSED_CLAIMS: ReadonlyArray<
	readonly [string, (record: Setup) => () => void]
> = [
	[
		"a name that does not fit",
		(record) => () =>
			record.claims.begin({ item: "AP-1", session: 1, sessionName: "" }),
	],
	[
		"a work item another session holds",
		(record) => {
			record.claims.begin({ item: "AP-1", session: 2 });
			return () =>
				record.claims.begin({ item: "AP-1", session: 1, sessionName: "a" });
		},
	],
	[
		"a done work item",
		(record) => {
			record.claims.begin({ item: "AP-1", session: 2 });
			record.claims.finish({ item: "AP-1", session: 2 });
			return () =>
				record.claims.begin({ item: "AP-1", session: 1, sessionName: "a" });
		},
	],
	[
		"an archived work item",
		(record) => {
			record.archive.archiveWorkItem("AP-1", api);
			return () =>
				record.claims.begin({ item: "AP-1", session: 1, sessionName: "a" });
		},
	],
	[
		"a work item that does not exist",
		(record) => () =>
			record.claims.begin({ item: "AP-9", session: 1, sessionName: "a" }),
	],
	[
		"a session that does not exist",
		(record) => () =>
			record.claims.begin({ item: "AP-1", session: 3, sessionName: "a" }),
	],
	[
		"a session that has ended",
		(record) => {
			record.handoffs.record({
				project: "AP",
				session: 1,
				done: "",
				left: "",
				learned: "",
				itemsDone: [],
				itemsLeft: [],
			});
			return () =>
				record.claims.begin({ item: "AP-1", session: 1, sessionName: "a" });
		},
	],
];

for (const [refusal, arrange] of REFUSED_CLAIMS) {
	test(`a claim with a name refused for ${refusal} leaves the log as it was`, () => {
		const record = recordWithTwoSessions();
		const claimNamed = arrange(record);
		const before = record.eventCount();

		assert.throws(claimNamed);

		assert.equal(record.eventCount(), before);
	});
}

test("a claim on an archived work item names nothing", () => {
	const record = recordWithTwoSessions();
	record.archive.archiveWorkItem("AP-1", api);

	assert.throws(() =>
		record.claims.begin({ item: "AP-1", session: 1, sessionName: "names" }),
	);

	assert.equal("name" in record.sessions.get("AP", 1), false);
});

// Each pair of checks but length before line break, which the tests of the
// claims hold, with a name that fails both and the problem named.
for (const [pair, name, problem] of [
	[
		"length before a character that cannot be shown",
		`${"a".repeat(30)}\t`,
		"it is 31 characters long and the limit is 30",
	],
	[
		"length before a space at an edge",
		`${"a".repeat(30)} `,
		"it is 31 characters long and the limit is 30",
	],
	[
		"length before a quotation mark",
		`${"a".repeat(30)}"`,
		"it is 31 characters long and the limit is 30",
	],
	[
		"a line break before a character that cannot be shown",
		"session\n\tnames",
		"it has a line break",
	],
	[
		"a line break before a space at an edge",
		"session names\n",
		"it has a line break",
	],
	["a line break before a quotation mark", 'the\n"tab"', "it has a line break"],
	[
		"a character that cannot be shown before a space at an edge",
		"\tnames",
		"it has a character that cannot be shown",
	],
	[
		"a character that cannot be shown before a quotation mark",
		'the\t"tab"',
		"it has a character that cannot be shown",
	],
	[
		"a space at an edge before a quotation mark",
		' the "tab"',
		"it starts or ends with a space",
	],
] as const) {
	test(`of two things wrong with a name, ${pair} is named`, () => {
		const record = recordWithTwoSessions();

		const claimNamed = () =>
			record.claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.throws(claimNamed, {
			message: `The session's name does not fit: ${problem}. Fix it and claim again.`,
		});
	});
}

for (const [what, name, problem] of [
	["no characters", "", "it is empty"],
	[
		"a character that cannot be shown",
		"session names",
		"it has a character that cannot be shown",
	],
	["a quotation mark", 'the "tab" title', "it has a quotation mark"],
] as const) {
	test(`a name of ${what} is refused in words that say so`, () => {
		const record = recordWithTwoSessions();

		const claimNamed = () =>
			record.claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.throws(claimNamed, {
			message: `The session's name does not fit: ${problem}. Fix it and claim again.`,
		});
	});
}

test("a handoff refused for a work item another session holds names the holder by its number alone", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 1, sessionName: "names" });

	const handOffWithHeld = () =>
		record.handoffs.record({
			project: "AP",
			session: 2,
			done: "",
			left: "",
			learned: "",
			itemsDone: [{ item: "AP-1" }],
			itemsLeft: [],
		});

	assert.throws(handOffWithHeld, WorkItemHeldError);
	assert.throws(handOffWithHeld, {
		message:
			"Work item AP-1 is held by session 1: claim another work item, or ask that session to finish or hand off.",
	});
});

test("a held work item's refusal names the holder by its newest name", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "first" });
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "second" });

	assert.throws(() => record.claims.begin({ item: "AP-1", session: 1 }), {
		message:
			'Work item AP-1 is held by session 2 "second": claim another work item, or ask that session to finish or hand off.',
	});
});

function handOff(record: Setup, session: number): void {
	record.handoffs.record({
		project: "AP",
		session,
		done: "",
		left: "",
		learned: "",
		itemsDone: [],
		itemsLeft: [],
	});
}

test("the briefing's claim names the session that holds it", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "names" });

	const [claim] = record.briefings.get("AP").claims;

	assert.deepEqual(claim, {
		id: "AP-1",
		kind: "task",
		title: "Task 1",
		heldBy: 2,
		heldByName: "names",
	});
});

test("the briefing's claim of a session with no name has no heldByName", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2 });

	const { claims } = record.briefings.get("AP");

	assert.deepEqual(
		claims.map((claim) => "heldByName" in claim),
		[false],
	);
});

test("the briefing's dead session has its name", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "names" });
	record.setTime(noon.add({ hours: 1 }));

	const names = record.briefings
		.get("AP")
		.deadSessions.map(({ session, name }) => ({ session, name }));

	assert.deepEqual(names, [
		{ session: 1, name: undefined },
		{ session: 2, name: "names" },
	]);
});

test("the briefing's dead session with no name has no name", () => {
	const record = recordWithTwoSessions();
	record.setTime(noon.add({ hours: 1 }));

	const { deadSessions } = record.briefings.get("AP");

	assert.deepEqual(
		deadSessions.map((dead) => "name" in dead),
		[false, false],
	);
});

test("the briefing's last handoff has the name of its session", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "names" });
	handOff(record, 2);

	const { lastHandoff } = record.briefings.get("AP");

	assert.equal(lastHandoff?.sessionName, "names");
});

test("the briefing's last handoff of a session with no name has no sessionName", () => {
	const record = recordWithTwoSessions();
	handOff(record, 2);

	const { lastHandoff } = record.briefings.get("AP");

	assert.equal(
		lastHandoff === undefined || "sessionName" in lastHandoff,
		false,
	);
});

test("the handoffs of a project are as before, with no sessionName", () => {
	const record = recordWithTwoSessions();
	record.claims.begin({ item: "AP-1", session: 2, sessionName: "names" });
	handOff(record, 2);

	const handoffs = record.handoffs.getAll("AP");

	assert.deepEqual(
		handoffs.map((handoff) => "sessionName" in handoff),
		[false],
	);
});

test("a naming has no entry in the feed: the claim's entry is the one", () => {
	const record = recordWithTwoSessions();
	const before = record.activityFeed.getOf("AP").length;

	record.claims.begin({ item: "AP-1", session: 1, sessionName: "names" });

	const added = record.activityFeed.getOf("AP").slice(0, -before);
	assert.deepEqual(
		added.map(({ what }) => what),
		["item-claimed"],
	);
});

test("a naming is not in the work item's history", () => {
	const record = recordWithTwoSessions();

	record.claims.begin({ item: "AP-1", session: 1, sessionName: "names" });

	assert.deepEqual(
		record.workItems.getHistory("AP-1").map(({ kind }) => kind),
		["item-created", "item-claimed"],
	);
});

const TWO_UNIT_EMOJI = "\u{1F600}";

for (const [what, name, problem] of [
	[
		"the character U+0000",
		"session\u0000names",
		"it has a character that cannot be shown",
	],
	[
		"the character U+001F",
		"session\u001fnames",
		"it has a character that cannot be shown",
	],
	[
		"the character U+007F",
		"session\u007fnames",
		"it has a character that cannot be shown",
	],
	[
		"a no-break space U+00A0 at its start",
		" names",
		"it starts or ends with a space",
	],
	[
		"a no-break space U+00A0 at its end",
		"names ",
		"it starts or ends with a space",
	],
	[
		"16 emoji of two code units each",
		TWO_UNIT_EMOJI.repeat(16),
		"it is 32 characters long and the limit is 30",
	],
] as const) {
	test(`a name of ${what} is refused`, () => {
		const record = recordWithTwoSessions();

		const claimNamed = () =>
			record.claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.throws(claimNamed, {
			message: `The session's name does not fit: ${problem}. Fix it and claim again.`,
		});
	});
}

for (const [what, name] of [
	["a no-break space U+00A0 in its middle", "session names"],
	["15 emoji of two code units each", TWO_UNIT_EMOJI.repeat(15)],
] as const) {
	test(`a name of ${what} fits`, () => {
		const record = recordWithTwoSessions();

		record.claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.equal(record.sessions.get("AP", 1).name, name);
	});
}
