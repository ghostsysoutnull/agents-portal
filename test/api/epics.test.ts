import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const EPICS = "/projects/AP/epics";

function epic(title: string, description = "") {
	return { title, description };
}

// The portal of portalWithTwoSessions, with the epics 1 to 3 of AP, created
// by an API caller.
async function portalWithThreeEpics(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["First", "Second", "Third"]) {
		await portal.post(EPICS, epic(`${name} purpose`));
	}
	return portal;
}

// The events of AP added since the given count, as kind and actor.
async function eventsSince(
	portal: Portal,
	count: number,
): Promise<{ kind: string; actor: object }[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events
		.slice(count)
		.map(({ kind, actor }: { kind: string; actor: object }) => ({
			kind,
			actor,
		}));
}

async function eventCount(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

const bySessionOne = { kind: "session", session: 1 };

// The state and the counts of an epic with no work items.
const withNoWorkItems = {
	state: "open",
	counts: { open: 0, started: 0, done: 0 },
};

test("creating an epic answers with the epic and its number", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EPICS, epic("Quality", "What."));

	assert.deepEqual(answer, {
		status: 200,
		body: {
			epic: {
				number: 1,
				title: "Quality",
				description: "What.",
				...withNoWorkItems,
			},
		},
	});
});

test("an epic created with a session is created by it, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	await portal.post(EPICS, { ...epic("Quality"), session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "epic-created", actor: bySessionOne },
	]);
});

test("an epic created without a session is created by an API caller", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	await portal.post(EPICS, epic("Quality"));

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "epic-created", actor: { kind: "api" } },
	]);
});

const MALFORMED_CREATIONS: ReadonlyArray<readonly [string, object]> = [
	["no title", { description: "" }],
	["no description", { title: "Quality" }],
	["a title that is not text", { title: 7, description: "" }],
	["an empty title", epic("")],
	["a title with a line break", epic("Quality\nand more")],
	["a description that is not text", { title: "Quality", description: 7 }],
];

for (const [what, body] of MALFORMED_CREATIONS) {
	test(`an epic's creation with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(EPICS, { ...body, session: 1 });

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

for (const session of [0, 1.5, "1"]) {
	test(`an epic's creation naming the session ${JSON.stringify(session)} is refused before anything is recorded`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(EPICS, { ...epic("Quality"), session });

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("an epic cannot be created in a project that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/epics", epic("Quality"));

	assert.equal(answer.status, 404);
});

test("an epic's title and description are kept untrimmed", async () => {
	const portal = await portalWithTwoSessions();
	const values = { title: " Quality ", description: "First line.\n\nMore. " };

	await portal.post(EPICS, values);

	const { body } = await portal.get(`${EPICS}/1`);
	assert.equal(body.epic.title, values.title);
	assert.equal(body.epic.description, values.description);
});

test("two epics of a project can have the same title", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(EPICS, epic("Quality"));

	const answer = await portal.post(EPICS, epic("Quality"));

	assert.equal(answer.status, 200);
	assert.equal(answer.body.epic.number, 2);
	assert.deepEqual(
		(await portal.get(EPICS)).body.epics.map(
			(each: { title: string }) => each.title,
		),
		["Quality", "Quality"],
	);
});

test("the epics are read in the order of their numbers", async () => {
	const portal = await portalWithThreeEpics();

	const answer = await portal.get(EPICS);

	assert.deepEqual(answer, {
		status: 200,
		body: {
			epics: [
				{
					number: 1,
					title: "First purpose",
					description: "",
					...withNoWorkItems,
				},
				{
					number: 2,
					title: "Second purpose",
					description: "",
					...withNoWorkItems,
				},
				{
					number: 3,
					title: "Third purpose",
					description: "",
					...withNoWorkItems,
				},
			],
		},
	});
});

test("a project with no epics reads an empty list", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(EPICS);

	assert.deepEqual(answer, { status: 200, body: { epics: [] } });
});

test("the epics of a project that does not exist are refused as not found", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/NO/epics");

	assert.equal(answer.status, 404);
});

test("an epic is read with its state and its history, in the shape a work item's has, and its work items beside it", async () => {
	const portal = await portalWithThreeEpics();
	portal.atMinute(5);
	await portal.post(`${EPICS}/2/edit`, { title: "New purpose", session: 1 });

	const answer = await portal.get(`${EPICS}/2`);

	assert.equal(answer.status, 200);
	assert.deepEqual(Object.keys(answer.body), [
		"asOf",
		"epic",
		"items",
		"slices",
	]);
	assert.deepEqual(answer.body.items, []);
	const { history, ...values } = answer.body.epic;
	assert.deepEqual(values, {
		number: 2,
		title: "New purpose",
		description: "",
		...withNoWorkItems,
	});
	assert.deepEqual(
		history.map(({ at, actor, kind, details }: Record<string, unknown>) => ({
			at,
			actor,
			kind,
			details,
		})),
		[
			{
				at: "2026-12-04T12:00:00Z",
				actor: { kind: "api" },
				kind: "epic-created",
				details: {
					epic: 2,
					epicTitle: "New purpose",
					title: "Second purpose",
					description: "",
				},
			},
			{
				at: "2026-12-04T12:05:00Z",
				actor: bySessionOne,
				kind: "epic-edited",
				details: { epic: 2, epicTitle: "New purpose", title: "New purpose" },
			},
		],
	);
});

for (const number of ["4", "0", "01", "x", "1.5"]) {
	test(`an epic "${number}" is not found`, async () => {
		const portal = await portalWithThreeEpics();

		const answer = await portal.get(`${EPICS}/${number}`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no epic/);
	});
}

test("an unknown epic's refusal names the project and the number, and says where the numbers are", async () => {
	const portal = await portalWithThreeEpics();

	const answer = await portal.get(`${EPICS}/4`);

	assert.equal(
		answer.body.refusal,
		"Project AP has no epic 4: list the project's epics for their numbers.",
	);
});

test("a number another project has an epic of, and this one has not, is not found", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/XY/epics", epic("Theirs"));

	const answer = await portal.get(`${EPICS}/1`);

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no epic 1/);
});

test("a slice's number names no epic", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/slices", epic("You see it"));

	const answer = await portal.get(`${EPICS}/1`);

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no epic 1/);
});

test("an epic of a project that does not exist is an unknown project", async () => {
	const portal = await portalWithThreeEpics();

	const answer = await portal.get("/projects/NO/epics/x");

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /project/i);
	assert.doesNotMatch(answer.body.refusal, /epic/);
});

test("an edit of an epic of a project that does not exist is refused as not found", async () => {
	const portal = await portalWithThreeEpics();

	const answer = await portal.post("/projects/NO/epics/1/edit", {
		title: "New purpose",
	});

	assert.equal(answer.status, 404);
	assert.doesNotMatch(answer.body.refusal, /epic/);
});

test("an edit answers with the epic as it is now, without its history", async () => {
	const portal = await portalWithThreeEpics();

	const answer = await portal.post(`${EPICS}/2/edit`, {
		description: "Changed.",
	});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			epic: {
				number: 2,
				title: "Second purpose",
				description: "Changed.",
				...withNoWorkItems,
			},
		},
	});
});

test("an edit with a session is made by it, after its sign of life", async () => {
	const portal = await portalWithThreeEpics();
	const before = await eventCount(portal);

	await portal.post(`${EPICS}/2/edit`, { title: "New purpose", session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "epic-edited", actor: bySessionOne },
	]);
});

test("an edit without a session is made by an API caller", async () => {
	const portal = await portalWithThreeEpics();
	const before = await eventCount(portal);

	await portal.post(`${EPICS}/2/edit`, { title: "New purpose" });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "epic-edited", actor: { kind: "api" } },
	]);
});

const MALFORMED_EDITS: ReadonlyArray<readonly [string, object]> = [
	["names neither title nor description", {}],
	["holds only unknown fields", { kind: "task" }],
	["has a title that is not text", { title: 7 }],
	["has an empty title", { title: "" }],
	["has a title with a line break", { title: "New\r\npurpose" }],
	["has a description that is not text", { description: 7 }],
];

for (const [what, body] of MALFORMED_EDITS) {
	test(`an epic's edit that ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithThreeEpics();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(`${EPICS}/2/edit`, {
			...body,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("an edit in which nothing differs is answered, adds no edit and is still a sign of life", async () => {
	const portal = await portalWithThreeEpics();
	const before = await eventCount(portal);

	const answer = await portal.post(`${EPICS}/2/edit`, {
		title: "Second purpose",
		description: "",
		session: 1,
	});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			epic: {
				number: 2,
				title: "Second purpose",
				description: "",
				...withNoWorkItems,
			},
		},
	});
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

for (const number of ["4", "0", "x"]) {
	test(`an edit of epic "${number}" is refused as not found, after the sign of life`, async () => {
		const portal = await portalWithThreeEpics();
		const before = await eventCount(portal);

		const answer = await portal.post(`${EPICS}/${number}/edit`, {
			title: "New purpose",
			session: 1,
		});

		assert.equal(answer.status, 404);
		assert.deepEqual(await eventsSince(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}

const WRITES: ReadonlyArray<readonly [string, string, object]> = [
	["a creation", EPICS, epic("Quality")],
	["an edit", `${EPICS}/1/edit`, { title: "New purpose" }],
];

for (const [what, path, body] of WRITES) {
	test(`${what} naming a session the project does not have is refused as not found, and adds no event`, async () => {
		const portal = await portalWithThreeEpics();
		const before = await eventCount(portal);

		const answer = await portal.post(path, { ...body, session: 9 });

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no session 9/);
		assert.deepEqual(await eventsSince(portal, before), []);
	});

	test(`${what} naming a session that has ended is refused, and adds no event`, async () => {
		const portal = await portalWithThreeEpics();
		await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
		const before = await eventCount(portal);

		const answer = await portal.post(path, { ...body, session: 1 });

		assert.equal(answer.status, 409);
		assert.deepEqual(await eventsSince(portal, before), []);
	});
}

test("the activity's feed has the epics created and edited", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/1/edit`, {
		description: "Changed.",
		title: "New purpose",
		session: 1,
	});

	const { body } = await portal.get("/projects/AP/activity");

	const at = "2026-12-04T12:00:00Z";
	assert.deepEqual(body.feed.slice(0, 2), [
		{
			at,
			what: "epic-edited",
			session: 1,
			epic: 1,
			epicTitle: "New purpose",
			changed: ["title", "description"],
		},
		{ at, what: "epic-created", epic: 3, epicTitle: "Third purpose" },
	]);
});
