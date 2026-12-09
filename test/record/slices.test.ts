import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { SliceOrderDoesNotFitError } from "../../src/record/slice-order-does-not-fit-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSliceError } from "../../src/record/unknown-slice-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = PortalRecord & {
	// The kind and the details of every event of the project AP that is about
	// slices, oldest first.
	readonly getSliceEvents: () => readonly object[];
	// The numbers of the project AP's slices, in their order.
	readonly getOrder: () => readonly number[];
};

// The projects AP and XY, with no slices, and the session 1 of AP.
function recordWithTwoProjects(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		getSliceEvents: () => record.log.getEvents("AP").flatMap(sliceEventOf),
		getOrder: () => record.slices.getAll("AP").map((slice) => slice.number),
	};
}

function sliceEventOf(event: RecordedEvent): object[] {
	return event.kind.startsWith("slice")
		? [{ kind: event.kind, details: event.details }]
		: [];
}

// The project AP gets three slices, numbered 1 to 3, created by an API caller.
function recordWithThreeSlices(): Setup {
	const setup = recordWithTwoProjects();
	for (const name of ["first", "second", "third"]) {
		setup.slices.create(
			{
				project: "AP",
				title: `You see the ${name} thing`,
				description: `What the ${name} slice shows.`,
			},
			api,
		);
	}
	return setup;
}

test("a project's slices are numbered from 1, in the order they were created", () => {
	const setup = recordWithTwoProjects();

	const first = setup.slices.create(
		{ project: "AP", title: "You see one", description: "" },
		api,
	);
	const second = setup.slices.create(
		{ project: "AP", title: "You see two", description: "" },
		api,
	);

	assert.deepEqual([first, second], [1, 2]);
});

test("each project counts its own slices", () => {
	const setup = recordWithThreeSlices();

	const number = setup.slices.create(
		{ project: "XY", title: "You see another", description: "" },
		api,
	);

	assert.equal(number, 1);
	assert.equal(setup.slices.getAll("AP").length, 3);
});

test("a slice has the title and the description it was created with, untrimmed", () => {
	const setup = recordWithTwoProjects();

	setup.slices.create(
		{
			project: "AP",
			title: " You see it ",
			description: "First line.\n\nMore.",
		},
		api,
	);

	assert.deepEqual(setup.slices.get({ project: "AP", slice: 1 }), {
		number: 1,
		title: " You see it ",
		description: "First line.\n\nMore.",
	});
});

test("creating a slice records its number, its title and its description, and who did it", () => {
	const setup = recordWithTwoProjects();

	setup.slices.create(
		{ project: "AP", title: "You see it", description: "What it shows." },
		sessionOne,
	);

	const created = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "slice-created");
	assert.equal(created.length, 1);
	assert.deepEqual(created[0]?.actor, sessionOne);
	assert.deepEqual(created[0]?.details, {
		slice: 1,
		title: "You see it",
		description: "What it shows.",
	});
});

test("the slices are read with their number, their title and their description", () => {
	const setup = recordWithThreeSlices();

	assert.deepEqual(setup.slices.getAll("AP")[1], {
		number: 2,
		title: "You see the second thing",
		description: "What the second slice shows.",
	});
});

test("until an order is set, the slices are in the order of their numbers", () => {
	const setup = recordWithThreeSlices();

	assert.deepEqual(setup.getOrder(), [1, 2, 3]);
});

test("a project with no slices has an empty list of them", () => {
	const setup = recordWithTwoProjects();

	assert.deepEqual(setup.slices.getAll("AP"), []);
});

test("the slices of a project that does not exist cannot be read", () => {
	const setup = recordWithTwoProjects();

	assert.throws(() => setup.slices.getAll("NO"), UnknownProjectError);
});

test("a slice cannot be created in a project that does not exist", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() =>
			setup.slices.create(
				{ project: "NO", title: "You see it", description: "" },
				api,
			),
		UnknownProjectError,
	);
});

test("a slice of a project that does not exist is an unknown project", () => {
	const setup = recordWithThreeSlices();
	const inNoProject = { project: "NO", slice: 1 };

	assert.throws(() => setup.slices.get(inNoProject), UnknownProjectError);
	assert.throws(
		() => setup.slices.getHistory(inNoProject),
		UnknownProjectError,
	);
	assert.throws(
		() => setup.slices.edit({ ...inNoProject, title: "You see" }, api),
		UnknownProjectError,
	);
});

test("a number the project has no slice of is an unknown slice", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.get({ project: "AP", slice: 4 }),
		UnknownSliceError,
	);
	assert.throws(
		() => setup.slices.get({ project: "XY", slice: 1 }),
		UnknownSliceError,
	);
});

test("an edit of the title leaves the description as it is", () => {
	const setup = recordWithThreeSlices();

	setup.slices.edit(
		{ project: "AP", slice: 2, title: "You see the new thing" },
		api,
	);

	assert.deepEqual(setup.slices.get({ project: "AP", slice: 2 }), {
		number: 2,
		title: "You see the new thing",
		description: "What the second slice shows.",
	});
});

test("an edit of the description leaves the title as it is", () => {
	const setup = recordWithThreeSlices();

	setup.slices.edit({ project: "AP", slice: 2, description: "Changed." }, api);

	assert.deepEqual(setup.slices.get({ project: "AP", slice: 2 }), {
		number: 2,
		title: "You see the second thing",
		description: "Changed.",
	});
});

test("an edit changes only the slice it names", () => {
	const setup = recordWithThreeSlices();

	setup.slices.edit({ project: "AP", slice: 2, description: "Changed." }, api);

	assert.equal(
		setup.slices.get({ project: "AP", slice: 1 }).description,
		"What the first slice shows.",
	);
	assert.equal(
		setup.slices.get({ project: "AP", slice: 3 }).description,
		"What the third slice shows.",
	);
});

test("an edit records only the values that differ from the ones the slice has", () => {
	const setup = recordWithThreeSlices();

	setup.slices.edit(
		{
			project: "AP",
			slice: 2,
			title: "You see the second thing",
			description: "Changed.",
		},
		sessionOne,
	);

	const edits = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "slice-edited");
	assert.equal(edits.length, 1);
	assert.deepEqual(edits[0]?.actor, sessionOne);
	assert.deepEqual(edits[0]?.details, { slice: 2, description: "Changed." });
});

test("an edit in which nothing differs records nothing", () => {
	const setup = recordWithThreeSlices();
	const before = setup.getSliceEvents().length;

	setup.slices.edit(
		{
			project: "AP",
			slice: 2,
			title: "You see the second thing",
			description: "What the second slice shows.",
		},
		api,
	);

	assert.equal(setup.getSliceEvents().length, before);
});

test("an edit of a title back to an earlier one is recorded, since it differs from the one the slice has now", () => {
	const setup = recordWithThreeSlices();
	setup.slices.edit({ project: "AP", slice: 1, title: "You see more" }, api);

	setup.slices.edit(
		{ project: "AP", slice: 1, title: "You see the first thing" },
		api,
	);

	assert.equal(
		setup.slices.get({ project: "AP", slice: 1 }).title,
		"You see the first thing",
	);
	assert.equal(
		setup.getSliceEvents().filter(isOfKind("slice-edited")).length,
		2,
	);
});

test("a slice that does not exist cannot be edited", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.edit({ project: "AP", slice: 4, title: "You see" }, api),
		UnknownSliceError,
	);
});

test("an order that is set is the order the slices are read in", () => {
	const setup = recordWithThreeSlices();

	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	assert.deepEqual(setup.getOrder(), [3, 1, 2]);
});

test("setting the order records the numbers in the order given, and who did it", () => {
	const setup = recordWithThreeSlices();

	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, sessionOne);

	const ordered = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "slices-ordered");
	assert.equal(ordered.length, 1);
	assert.deepEqual(ordered[0]?.actor, sessionOne);
	assert.deepEqual(ordered[0]?.details, { slices: [3, 1, 2] });
});

test("a slice keeps its number, its title and its description when the order changes", () => {
	const setup = recordWithThreeSlices();

	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	assert.deepEqual(setup.slices.get({ project: "AP", slice: 3 }), {
		number: 3,
		title: "You see the third thing",
		description: "What the third slice shows.",
	});
});

test("the last order set is the one that holds", () => {
	const setup = recordWithThreeSlices();
	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	setup.slices.setOrder({ project: "AP", slices: [2, 3, 1] }, api);

	assert.deepEqual(setup.getOrder(), [2, 3, 1]);
});

test("a slice created after an order was set goes last, and gets the next number", () => {
	const setup = recordWithThreeSlices();
	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	const number = setup.slices.create(
		{ project: "AP", title: "You see a fourth thing", description: "" },
		api,
	);

	assert.equal(number, 4);
	assert.deepEqual(setup.getOrder(), [3, 1, 2, 4]);
});

test("an order that is the one the slices have records nothing", () => {
	const setup = recordWithThreeSlices();
	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);
	const before = setup.getSliceEvents().length;

	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	assert.equal(setup.getSliceEvents().length, before);
});

test("the order by number, set before any other, records nothing", () => {
	const setup = recordWithThreeSlices();
	const before = setup.getSliceEvents().length;

	setup.slices.setOrder({ project: "AP", slices: [1, 2, 3] }, api);

	assert.equal(setup.getSliceEvents().length, before);
});

test("an order that leaves a slice out is refused, and changes nothing", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.setOrder({ project: "AP", slices: [3, 1] }, api),
		SliceOrderDoesNotFitError,
	);
	assert.deepEqual(setup.getOrder(), [1, 2, 3]);
});

test("an order that names a slice twice is refused, and changes nothing", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.setOrder({ project: "AP", slices: [3, 1, 2, 3] }, api),
		SliceOrderDoesNotFitError,
	);
	assert.deepEqual(setup.getOrder(), [1, 2, 3]);
	assert.deepEqual(
		setup.getSliceEvents().filter(isOfKind("slices-ordered")),
		[],
	);
});

test("an order that names a slice the project does not have is refused, and changes nothing", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.setOrder({ project: "AP", slices: [3, 1, 2, 4] }, api),
		SliceOrderDoesNotFitError,
	);
	assert.deepEqual(setup.getOrder(), [1, 2, 3]);
	assert.deepEqual(
		setup.getSliceEvents().filter(isOfKind("slices-ordered")),
		[],
	);
});

test("a refused order names every number that does not fit, of all three sorts, in rising order", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() =>
			setup.slices.setOrder({ project: "AP", slices: [5, 1, 4, 1, 1] }, api),
		{
			message:
				"The order must name every slice of the project that is not archived, once. Left out: 2, 3. Named twice: 1. Not a slice: 4, 5.",
		},
	);
});

test("a refused order lists a number that is not a slice under that sort alone, however often it is named", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() =>
			setup.slices.setOrder({ project: "AP", slices: [1, 2, 3, 4, 4] }, api),
		{
			message:
				"The order must name every slice of the project that is not archived, once. Not a slice: 4.",
		},
	);
});

test("a refused order leaves out of its line a sort with no number", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.setOrder({ project: "AP", slices: [3, 1] }, api),
		{
			message:
				"The order must name every slice of the project that is not archived, once. Left out: 2.",
		},
	);
});

test("the empty order fits a project with no slices, and records nothing", () => {
	const setup = recordWithTwoProjects();

	setup.slices.setOrder({ project: "AP", slices: [] }, api);

	assert.deepEqual(setup.getSliceEvents(), []);
});

test("the order of a project that does not exist cannot be set", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() => setup.slices.setOrder({ project: "NO", slices: [] }, api),
		UnknownProjectError,
	);
});

test("a slice's history is its creation and its edits, oldest first", () => {
	const setup = recordWithThreeSlices();
	setup.slices.edit({ project: "AP", slice: 2, title: "You see more" }, api);
	setup.slices.edit({ project: "AP", slice: 3, title: "You see less" }, api);
	setup.slices.edit({ project: "AP", slice: 2, description: "Changed." }, api);

	const history = setup.slices.getHistory({ project: "AP", slice: 2 });

	assert.deepEqual(
		history.map((event) => [event.kind, event.details]),
		[
			[
				"slice-created",
				{
					slice: 2,
					title: "You see the second thing",
					description: "What the second slice shows.",
				},
			],
			["slice-edited", { slice: 2, title: "You see more" }],
			["slice-edited", { slice: 2, description: "Changed." }],
		],
	);
});

test("the setting of the order is in no slice's history", () => {
	const setup = recordWithThreeSlices();

	setup.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	assert.deepEqual(
		setup.slices
			.getHistory({ project: "AP", slice: 3 })
			.map((event) => event.kind),
		["slice-created"],
	);
});

test("a slice that does not exist has no history to read", () => {
	const setup = recordWithThreeSlices();

	assert.throws(
		() => setup.slices.getHistory({ project: "AP", slice: 4 }),
		UnknownSliceError,
	);
	assert.throws(
		() => setup.slices.getHistory({ project: "XY", slice: 1 }),
		UnknownSliceError,
	);
});

function isOfKind(kind: string): (event: object) => boolean {
	return (event) => "kind" in event && event.kind === kind;
}
