import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const bySessionOne = { kind: "session", session: 1 };
const byApiCaller = { kind: "api" };

function causePathOf(item: string, project = "AP"): string {
	return `/projects/${project}/items/${item}/cause`;
}

// The events of AP, as kind and actor.
async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({ kind, actor }: { kind: string; actor: object }) => ({ kind, actor }),
	);
}

async function eventsAfter(
	portal: Portal,
	before: readonly object[],
): Promise<object[]> {
	return (await eventsOf(portal)).slice(before.length);
}

async function fileDefect(portal: Portal, title: string): Promise<string> {
	const { body } = await portal.post("/projects/AP/items", {
		kind: "defect",
		title,
		description: "",
	});
	return body.item.id;
}

async function finishBySessionOne(
	portal: Portal,
	item: string,
	cause: string,
): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
	await portal.post(`/projects/AP/items/${item}/finish`, { session: 1, cause });
}

// The portal of portalWithTwoSessions, with the tasks AP-1 and AP-2, and:
// - AP-3, a defect done with the cause AP-1;
// - AP-4, a defect done with the cause unknown;
// - AP-5, a defect that is open, and AP-6, a defect that session 2 holds.
async function portalWithDefects(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const title of ["Third", "Fourth", "Fifth", "Sixth"]) {
		await fileDefect(portal, `The ${title.toLowerCase()} defect`);
	}
	await finishBySessionOne(portal, "AP-3", "AP-1");
	await finishBySessionOne(portal, "AP-4", "unknown");
	await portal.post("/projects/AP/items/AP-6/claim", { session: 2 });
	return portal;
}

// What the address takes and does

test("a cause recorded later answers with the defect alone, with its cause", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post(causePathOf("AP-4"), { cause: "AP-2" });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-4",
				kind: "defect",
				title: "The fourth defect",
				description: "",
				status: "done",
				cause: "AP-2",
			},
		},
	});
});

test("a cause with a session is recorded by it, after its sign of life", async () => {
	const portal = await portalWithDefects();
	const before = await eventsOf(portal);

	await portal.post(causePathOf("AP-3"), { cause: "AP-2", session: 1 });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "cause-recorded", actor: bySessionOne },
	]);
});

test("a cause without a session is recorded by an API caller", async () => {
	const portal = await portalWithDefects();
	const before = await eventsOf(portal);

	await portal.post(causePathOf("AP-3"), { cause: "AP-2" });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "cause-recorded", actor: byApiCaller },
	]);
});

test("the cause the defect has already records nothing but the sign of life, and is answered as done", async () => {
	const portal = await portalWithDefects();
	const before = await eventsOf(portal);

	const answer = await portal.post(causePathOf("AP-3"), {
		cause: "AP-1",
		session: 1,
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.cause, "AP-1");
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a corrected cause moves the defect from the old cause's defects caused to the new one's", async () => {
	const portal = await portalWithDefects();

	await portal.post(causePathOf("AP-3"), { cause: "AP-2" });

	const old = await portal.get("/projects/AP/items/AP-1");
	const corrected = await portal.get("/projects/AP/items/AP-2");
	const defect = await portal.get("/projects/AP/items/AP-3");
	assert.deepEqual(old.body.defectsCaused, []);
	assert.deepEqual(
		corrected.body.defectsCaused.map(({ id }: { id: string }) => id),
		["AP-3"],
	);
	assert.equal(defect.body.cause.id, "AP-2");
});

const MALFORMED_BODIES: ReadonlyArray<readonly [string, object]> = [
	["no cause", { session: 1 }],
	["an empty cause", { cause: "", session: 1 }],
	["a cause that is a number", { cause: 1, session: 1 }],
	["a session 0", { cause: "AP-2", session: 0 }],
];

for (const [what, body] of MALFORMED_BODIES) {
	test(`a cause with ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithDefects();
		const before = await eventsOf(portal);

		const answer = await portal.post(causePathOf("AP-3"), body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventsOf(portal), before);
	});
}

// The refusals, in their order, each with nothing recorded but the sign of
// life. Each names a refusal that a later one would also give.

const REFUSALS: ReadonlyArray<{
	readonly name: string;
	readonly item: string;
	readonly cause: string;
	readonly status: number;
	readonly refusal: string;
}> = [
	{
		name: "a work item that does not exist",
		item: "AP-99",
		cause: "unknown",
		status: 404,
		refusal: "There is no work item AP-99: list the project's work items.",
	},
	{
		name: "a work item that is not a defect",
		item: "AP-1",
		cause: "unknown",
		status: 400,
		refusal:
			"Work item AP-1 is not a defect, so it has no cause: record a cause on a defect.",
	},
	{
		name: "an archived defect",
		item: "AP-5",
		cause: "unknown",
		status: 409,
		refusal: "Work item AP-5 is archived: restore it first.",
	},
	{
		name: "a defect that is open",
		item: "AP-7",
		cause: "unknown",
		status: 409,
		refusal:
			"Work item AP-7 is not done: its cause is stated when it is finished.",
	},
	{
		name: "a defect that a session holds",
		item: "AP-6",
		cause: "unknown",
		status: 409,
		refusal:
			"Work item AP-6 is not done: its cause is stated when it is finished.",
	},
	{
		name: "the word unknown",
		item: "AP-3",
		cause: "unknown",
		status: 400,
		refusal: '"unknown" is no work item: name the work item that caused AP-3.',
	},
	{
		name: "the defect itself",
		item: "AP-3",
		cause: "AP-3",
		status: 400,
		refusal:
			"Work item AP-3 cannot be the cause of AP-3: name another work item of the same project.",
	},
	{
		name: "a work item of another project",
		item: "AP-3",
		cause: "XY-1",
		status: 400,
		refusal:
			"Work item XY-1 cannot be the cause of AP-3: name another work item of the same project.",
	},
	{
		name: "a cause that names no work item",
		item: "AP-3",
		cause: "AP-99",
		status: 404,
		refusal: "There is no work item AP-99: list the project's work items.",
	},
	{
		name: "a cause that is no id but reads as the project's own",
		item: "AP-3",
		cause: "AP1",
		status: 404,
		refusal: "There is no work item AP1: list the project's work items.",
	},
];

for (const { name, item, cause, status, refusal } of REFUSALS) {
	test(`${name} is refused with ${status} and its line, after the sign of life`, async () => {
		const portal = await portalWithDefects();
		await portal.post("/projects/AP/items/AP-5/archive", {});
		await fileDefect(portal, "The seventh defect");
		const before = await eventsOf(portal);

		const answer = await portal.post(causePathOf(item), {
			cause,
			session: 1,
		});

		assert.deepEqual(answer, { status, body: { refusal } });
		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}

// Which refusal comes before the work item

test("a body that does not fit is refused before a project that does not exist", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post(causePathOf("NO-1", "NO"), {
		session: 1,
	});

	assert.equal(answer.status, 400);
});

test("a project that does not exist is refused with 404, before a session it does not have", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post(causePathOf("NO-1", "NO"), {
		cause: "NO-2",
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no project with the key NO/);
});

test("a project that does not exist is refused with 404, with the rest of the address wrong too", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post(causePathOf("AP-99", "NO"), {
		cause: "unknown",
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no project with the key NO/);
});

test("a session that is not one of the project is refused with 404, before a work item that does not exist", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post(causePathOf("AP-99"), {
		cause: "AP-1",
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a session that has ended is refused with 409, before a work item that does not exist, and records nothing", async () => {
	const portal = await portalWithDefects();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventsOf(portal);

	const answer = await portal.post(causePathOf("AP-99"), {
		cause: "AP-1",
		session: 1,
	});

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventsOf(portal), before);
});

test("a work item of another project in the address is answered as one that does not exist", async () => {
	const portal = await portalWithDefects();

	const answer = await portal.post("/projects/AP/items/XY-1/cause", {
		cause: "AP-1",
	});

	assert.equal(answer.status, 404);
});

// The feed

test("the activity's feed has the cause recorded later, as a cause recorded at a finish", async () => {
	const portal = await portalWithDefects();
	await portal.post(causePathOf("AP-3"), { cause: "AP-2", session: 1 });

	const { body } = await portal.get("/projects/AP/activity");

	const { at: _at, ...newest } = body.feed[0];
	assert.deepEqual(newest, {
		what: "cause-recorded",
		item: "AP-3",
		itemTitle: "The third defect",
		cause: "AP-2",
		causeTitle: "The second task",
		session: 1,
	});
});
