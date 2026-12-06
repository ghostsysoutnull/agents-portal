import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownEpicError } from "../../src/record/unknown-epic-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = PortalRecord & {
	// The kind and the details of every event of the project AP, oldest first.
	readonly getEvents: () => readonly object[];
	// The kind and the details of every event of the project AP that is about
	// epics, oldest first.
	readonly getEpicEvents: () => readonly object[];
};

// The projects AP and XY, with no epics, and the session 1 of AP.
function recordWithTwoProjects(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const getEvents = () => record.log.getEvents("AP").map(kindAndDetails);
	return {
		...record,
		getEvents,
		getEpicEvents: () => getEvents().filter(isAboutEpics),
	};
}

function kindAndDetails(event: RecordedEvent): {
	kind: string;
	details: object;
} {
	return { kind: event.kind, details: event.details };
}

function isAboutEpics(event: { kind: string }): boolean {
	return event.kind.startsWith("epic");
}

// The project AP gets three epics, numbered 1 to 3, created by an API caller.
function recordWithThreeEpics(): Setup {
	const setup = recordWithTwoProjects();
	for (const name of ["First", "Second", "Third"]) {
		setup.epics.create(
			{
				project: "AP",
				title: `${name} purpose`,
				description: `What the ${name.toLowerCase()} epic is for.`,
			},
			api,
		);
	}
	return setup;
}

test("a project's epics are numbered from 1, in the order they were created", () => {
	const setup = recordWithTwoProjects();

	const first = setup.epics.create(
		{ project: "AP", title: "Cost and time", description: "" },
		api,
	);
	const second = setup.epics.create(
		{ project: "AP", title: "Quality", description: "" },
		api,
	);

	assert.deepEqual([first, second], [1, 2]);
});

test("each project counts its own epics", () => {
	const setup = recordWithThreeEpics();

	const number = setup.epics.create(
		{ project: "XY", title: "Another purpose", description: "" },
		api,
	);

	assert.equal(number, 1);
	assert.equal(setup.epics.getAll("AP").length, 3);
	assert.equal(setup.epics.getAll("XY").length, 1);
});

test("epics and slices are counted apart", () => {
	const setup = recordWithTwoProjects();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);
	setup.slices.create(
		{ project: "AP", title: "You see two", description: "" },
		api,
	);

	const epic = setup.epics.create(
		{ project: "AP", title: "Quality", description: "" },
		api,
	);
	const slice = setup.slices.create(
		{ project: "AP", title: "You see three", description: "" },
		api,
	);

	assert.equal(epic, 1);
	assert.equal(slice, 3);
	assert.equal(setup.epics.getAll("AP").length, 1);
	assert.equal(setup.slices.getAll("AP").length, 3);
});

test("an epic has the title and the description it was created with, untrimmed", () => {
	const setup = recordWithTwoProjects();

	setup.epics.create(
		{
			project: "AP",
			title: " Cost and time ",
			description: "First line.\n\nMore.",
		},
		api,
	);

	assert.deepEqual(setup.epics.get({ project: "AP", epic: 1 }), {
		number: 1,
		title: " Cost and time ",
		description: "First line.\n\nMore.",
	});
});

test("two epics of a project can have the same title", () => {
	const setup = recordWithTwoProjects();
	const quality = { project: "AP", title: "Quality", description: "" };

	setup.epics.create(quality, api);
	const second = setup.epics.create(quality, api);

	assert.equal(second, 2);
	assert.deepEqual(
		setup.epics.getAll("AP").map((epic) => epic.title),
		["Quality", "Quality"],
	);
});

test("creating an epic records its number, its title and its description, and who did it", () => {
	const setup = recordWithTwoProjects();
	const before = setup.getEvents().length;

	setup.epics.create(
		{ project: "AP", title: "Quality", description: "What it is for." },
		sessionOne,
	);

	const added = setup.log.getEvents("AP").slice(before);
	assert.equal(added.length, 1);
	assert.equal(added[0]?.kind, "epic-created");
	assert.deepEqual(added[0]?.actor, sessionOne);
	assert.deepEqual(added[0]?.details, {
		epic: 1,
		title: "Quality",
		description: "What it is for.",
	});
});

test("the epics are read in the order of their numbers, each with its number, its title and its description", () => {
	const setup = recordWithThreeEpics();

	assert.deepEqual(setup.epics.getAll("AP"), [
		{
			number: 1,
			title: "First purpose",
			description: "What the first epic is for.",
		},
		{
			number: 2,
			title: "Second purpose",
			description: "What the second epic is for.",
		},
		{
			number: 3,
			title: "Third purpose",
			description: "What the third epic is for.",
		},
	]);
});

test("an order of the slices does not move the epics", () => {
	const setup = recordWithThreeEpics();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);
	setup.slices.create(
		{ project: "AP", title: "You see two", description: "" },
		api,
	);

	setup.slices.setOrder({ project: "AP", slices: [2, 1] }, api);

	assert.deepEqual(
		setup.epics.getAll("AP").map((epic) => epic.number),
		[1, 2, 3],
	);
});

test("a project with no epics has an empty list of them", () => {
	const setup = recordWithTwoProjects();

	assert.deepEqual(setup.epics.getAll("AP"), []);
});

test("the epics of a project that does not exist cannot be read", () => {
	const setup = recordWithTwoProjects();

	assert.throws(() => setup.epics.getAll("NO"), UnknownProjectError);
});

test("an epic cannot be created in a project that does not exist", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() =>
			setup.epics.create(
				{ project: "NO", title: "Quality", description: "" },
				api,
			),
		UnknownProjectError,
	);
});

test("an epic of a project that does not exist is an unknown project", () => {
	const setup = recordWithThreeEpics();
	const inNoProject = { project: "NO", epic: 1 };

	assert.throws(() => setup.epics.get(inNoProject), UnknownProjectError);
	assert.throws(() => setup.epics.getHistory(inNoProject), UnknownProjectError);
	assert.throws(
		() => setup.epics.edit({ ...inNoProject, title: "Quality" }, api),
		UnknownProjectError,
	);
});

test("a number the project has no epic of is an unknown epic", () => {
	const setup = recordWithThreeEpics();

	assert.throws(
		() => setup.epics.get({ project: "AP", epic: 4 }),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.epics.get({ project: "XY", epic: 1 }),
		UnknownEpicError,
	);
});

test("an unknown epic's line names the project and the number, and says where the numbers are", () => {
	const setup = recordWithThreeEpics();

	assert.throws(() => setup.epics.get({ project: "AP", epic: 4 }), {
		message:
			"Project AP has no epic 4: list the project's epics for their numbers.",
	});
});

test("a slice's number names no epic", () => {
	const setup = recordWithTwoProjects();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);

	assert.throws(
		() => setup.epics.get({ project: "AP", epic: 1 }),
		UnknownEpicError,
	);
});

test("an edit of the title leaves the description as it is", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit({ project: "AP", epic: 2, title: "New purpose" }, api);

	assert.deepEqual(setup.epics.get({ project: "AP", epic: 2 }), {
		number: 2,
		title: "New purpose",
		description: "What the second epic is for.",
	});
});

test("an edit of the description leaves the title as it is", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit({ project: "AP", epic: 2, description: "Changed." }, api);

	assert.deepEqual(setup.epics.get({ project: "AP", epic: 2 }), {
		number: 2,
		title: "Second purpose",
		description: "Changed.",
	});
});

test("an edit of both changes both", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit(
		{ project: "AP", epic: 2, title: "New purpose", description: "Changed." },
		api,
	);

	assert.deepEqual(setup.epics.get({ project: "AP", epic: 2 }), {
		number: 2,
		title: "New purpose",
		description: "Changed.",
	});
});

test("an edit changes only the epic it names", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit(
		{ project: "AP", epic: 2, title: "New purpose", description: "Changed." },
		api,
	);

	assert.deepEqual(setup.epics.get({ project: "AP", epic: 1 }), {
		number: 1,
		title: "First purpose",
		description: "What the first epic is for.",
	});
	assert.deepEqual(setup.epics.get({ project: "AP", epic: 3 }), {
		number: 3,
		title: "Third purpose",
		description: "What the third epic is for.",
	});
});

test("an edit of an epic leaves the slice of the same number as it is", () => {
	const setup = recordWithThreeEpics();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "What it shows." },
		api,
	);

	setup.epics.edit(
		{ project: "AP", epic: 1, title: "New purpose", description: "Changed." },
		api,
	);

	assert.deepEqual(setup.slices.get({ project: "AP", slice: 1 }), {
		number: 1,
		title: "You see one",
		description: "What it shows.",
	});
});

test("an edit of an epic leaves the epic of the same number in another project as it is", () => {
	const setup = recordWithThreeEpics();
	setup.epics.create(
		{ project: "XY", title: "Another purpose", description: "Theirs." },
		api,
	);

	setup.epics.edit({ project: "AP", epic: 1, title: "New purpose" }, api);

	assert.deepEqual(setup.epics.get({ project: "XY", epic: 1 }), {
		number: 1,
		title: "Another purpose",
		description: "Theirs.",
	});
});

test("an edit records only the values that differ from the ones the epic has", () => {
	const setup = recordWithThreeEpics();
	const before = setup.getEvents().length;

	setup.epics.edit(
		{
			project: "AP",
			epic: 2,
			title: "Second purpose",
			description: "Changed.",
		},
		sessionOne,
	);

	const added = setup.log.getEvents("AP").slice(before);
	assert.equal(added.length, 1);
	assert.equal(added[0]?.kind, "epic-edited");
	assert.deepEqual(added[0]?.actor, sessionOne);
	assert.deepEqual(added[0]?.details, { epic: 2, description: "Changed." });
});

test("an edit of the title alone records the title alone", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit(
		{
			project: "AP",
			epic: 2,
			title: "New purpose",
			description: "What the second epic is for.",
		},
		api,
	);

	assert.deepEqual(setup.getEpicEvents().at(-1), {
		kind: "epic-edited",
		details: { epic: 2, title: "New purpose" },
	});
});

test("an edit of both records both", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit(
		{ project: "AP", epic: 2, title: "New purpose", description: "Changed." },
		api,
	);

	assert.deepEqual(setup.getEpicEvents().at(-1), {
		kind: "epic-edited",
		details: { epic: 2, title: "New purpose", description: "Changed." },
	});
});

test("an edit in which nothing differs records nothing", () => {
	const setup = recordWithThreeEpics();
	const before = setup.getEvents().length;

	setup.epics.edit(
		{
			project: "AP",
			epic: 2,
			title: "Second purpose",
			description: "What the second epic is for.",
		},
		api,
	);

	assert.equal(setup.getEvents().length, before);
});

test("a title that differs by a space at its end differs", () => {
	const setup = recordWithThreeEpics();

	setup.epics.edit({ project: "AP", epic: 2, title: "Second purpose " }, api);

	assert.equal(
		setup.epics.get({ project: "AP", epic: 2 }).title,
		"Second purpose ",
	);
	assert.deepEqual(setup.getEpicEvents().at(-1), {
		kind: "epic-edited",
		details: { epic: 2, title: "Second purpose " },
	});
});

test("an edit of a title back to an earlier one is recorded, since it differs from the one the epic has now", () => {
	const setup = recordWithThreeEpics();
	setup.epics.edit({ project: "AP", epic: 1, title: "New purpose" }, api);

	setup.epics.edit({ project: "AP", epic: 1, title: "First purpose" }, api);

	assert.equal(
		setup.epics.get({ project: "AP", epic: 1 }).title,
		"First purpose",
	);
	assert.equal(setup.getEpicEvents().filter(isOfKind("epic-edited")).length, 2);
});

test("an epic that does not exist cannot be edited, and nothing is recorded", () => {
	const setup = recordWithThreeEpics();
	const before = setup.getEvents().length;

	assert.throws(
		() => setup.epics.edit({ project: "AP", epic: 4, title: "Quality" }, api),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.epics.edit({ project: "XY", epic: 1, title: "Quality" }, api),
		UnknownEpicError,
	);
	assert.equal(setup.getEvents().length, before);
	assert.equal(setup.epics.getAll("AP").length, 3);
});

test("an epic's history is its creation and its edits, oldest first", () => {
	const setup = recordWithThreeEpics();
	setup.epics.edit({ project: "AP", epic: 2, title: "New purpose" }, api);
	setup.epics.edit({ project: "AP", epic: 3, title: "Other purpose" }, api);
	setup.epics.edit({ project: "AP", epic: 2, description: "Changed." }, api);

	const history = setup.epics.getHistory({ project: "AP", epic: 2 });

	assert.deepEqual(
		history.map((event) => [event.kind, event.details]),
		[
			[
				"epic-created",
				{
					epic: 2,
					title: "Second purpose",
					description: "What the second epic is for.",
				},
			],
			["epic-edited", { epic: 2, title: "New purpose" }],
			["epic-edited", { epic: 2, description: "Changed." }],
		],
	);
});

test("each event of an epic's history has who did it and when", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.epics.create(
		{ project: "AP", title: "Quality", description: "" },
		api,
	);
	now = noon.add({ minutes: 5 });
	record.epics.edit({ project: "AP", epic: 1, title: "Cost" }, sessionOne);

	const history = record.epics.getHistory({ project: "AP", epic: 1 });

	assert.deepEqual(
		history.map((event) => [event.kind, event.actor, event.at.toString()]),
		[
			["epic-created", api, "2026-12-04T12:00:00Z"],
			["epic-edited", sessionOne, "2026-12-04T12:05:00Z"],
		],
	);
});

test("an epic's history has nothing of the slice of the same number", () => {
	const setup = recordWithThreeEpics();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);
	setup.slices.edit({ project: "AP", slice: 1, title: "You see more" }, api);

	assert.deepEqual(
		setup.epics
			.getHistory({ project: "AP", epic: 1 })
			.map((event) => event.kind),
		["epic-created"],
	);
});

test("a slice's history has nothing of the epic of the same number", () => {
	const setup = recordWithThreeEpics();
	setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);
	setup.epics.edit({ project: "AP", epic: 1, title: "New purpose" }, api);

	assert.deepEqual(
		setup.slices
			.getHistory({ project: "AP", slice: 1 })
			.map((event) => event.kind),
		["slice-created"],
	);
});

test("an epic's history has nothing of the epic of the same number in another project", () => {
	const setup = recordWithThreeEpics();
	setup.epics.create(
		{ project: "XY", title: "Another purpose", description: "" },
		api,
	);
	setup.epics.edit({ project: "XY", epic: 1, title: "Theirs" }, api);

	assert.deepEqual(
		setup.epics
			.getHistory({ project: "AP", epic: 1 })
			.map((event) => event.kind),
		["epic-created"],
	);
});

test("an epic that does not exist has no history to read", () => {
	const setup = recordWithThreeEpics();

	assert.throws(
		() => setup.epics.getHistory({ project: "AP", epic: 4 }),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.epics.getHistory({ project: "XY", epic: 1 }),
		UnknownEpicError,
	);
});

function isOfKind(kind: string): (event: object) => boolean {
	return (event) => "kind" in event && event.kind === kind;
}
