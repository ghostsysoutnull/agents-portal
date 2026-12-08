import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const RELEASE_AP_1 = "/projects/AP/items/AP-1/release";

const bySessionOne = { kind: "session", session: 1 };
const bySessionTwo = { kind: "session", session: 2 };
const byApiCaller = { kind: "api" };

function releasePathOf(item: string, project = "AP"): string {
	return `/projects/${project}/items/${item}/release`;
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

// The portal of portalWithTwoSessions, with AP-1 held by session 1.
async function portalWithFirstTaskHeld(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

// What the address takes and does

test("a release answers with the work item alone, started", async () => {
	const portal = await portalWithFirstTaskHeld();

	const answer = await portal.post(RELEASE_AP_1, {});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-1",
				kind: "task",
				title: "The first task",
				description: "",
				status: "started",
			},
		},
	});
});

test("a release with a session is done by it, after its sign of life", async () => {
	const portal = await portalWithFirstTaskHeld();
	const before = await eventsOf(portal);

	await portal.post(RELEASE_AP_1, { session: 2 });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionTwo },
		{ kind: "item-released", actor: bySessionTwo },
	]);
});

test("a release without a session is done by an API caller", async () => {
	const portal = await portalWithFirstTaskHeld();
	const before = await eventsOf(portal);

	await portal.post(RELEASE_AP_1, {});

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "item-released", actor: byApiCaller },
	]);
});

test("a session releases its own claim", async () => {
	const portal = await portalWithFirstTaskHeld();

	await portal.post(RELEASE_AP_1, { session: 1 });

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.item, undefined);
});

test("a session releases another session's claim, which ends at the release", async () => {
	const portal = await portalWithFirstTaskHeld();
	portal.atMinute(7);

	await portal.post(RELEASE_AP_1, { session: 2 });

	const { body } = await portal.get("/projects/AP/items/AP-1");
	assert.deepEqual(
		body.claims.map(({ session, endedAt }: Record<string, unknown>) => ({
			session,
			endedAt,
		})),
		[{ session: 1, endedAt: "2026-12-04T12:07:00Z" }],
	);
});

const MALFORMED_BODIES: ReadonlyArray<readonly [string, object]> = [
	["a session 0", { session: 0 }],
	["a session that is not whole", { session: 1.5 }],
	["a session as text", { session: "1" }],
];

for (const [what, body] of MALFORMED_BODIES) {
	test(`a release with ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithFirstTaskHeld();
		const before = await eventsOf(portal);

		const answer = await portal.post(RELEASE_AP_1, body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventsOf(portal), before);
	});
}

// What is refused

test("a work item that no session holds is refused with 409 and its line, after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventsOf(portal);

	const answer = await portal.post(RELEASE_AP_1, { session: 1 });

	assert.deepEqual(answer, {
		status: 409,
		body: {
			refusal:
				"Work item AP-1 is held by no session: there is no claim to release.",
		},
	});
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a work item whose session was found dead is refused, as held by no session", async () => {
	const portal = await portalWithFirstTaskHeld();
	portal.atMinute(31);

	const answer = await portal.post(RELEASE_AP_1, { session: 2 });

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /held by no session/);
});

test("a dead session that releases the work item it held gets it back first, and releases it", async () => {
	const portal = await portalWithFirstTaskHeld();
	portal.atMinute(31);

	const answer = await portal.post(RELEASE_AP_1, { session: 1 });

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.item, undefined);
});

// Which refusal comes first

test("a body that does not fit is refused before a project that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(releasePathOf("NO-1", "NO"), {
		session: 0,
	});

	assert.equal(answer.status, 400);
});

test("a project that does not exist is refused with 404, before a session it does not have", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(releasePathOf("NO-1", "NO"), {
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no project with the key NO/);
});

test("a session that is not one of the project is refused with 404, before a work item that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(releasePathOf("AP-9"), { session: 9 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a session that has ended is refused with 409, before a work item that does not exist, and records nothing", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventsOf(portal);

	const answer = await portal.post(releasePathOf("AP-9"), { session: 1 });

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventsOf(portal), before);
});

test("a work item that does not exist is refused with 404, after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventsOf(portal);

	const answer = await portal.post(releasePathOf("AP-9"), { session: 1 });

	assert.deepEqual(answer, {
		status: 404,
		body: {
			refusal: "There is no work item AP-9: list the project's work items.",
		},
	});
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await portal.post("/projects/XY/items/XY-1/claim", { session: 1 });

	const answer = await portal.post(releasePathOf("XY-1"), {});

	assert.equal(answer.status, 404);
});

// The feed and the history

test("the activity's feed has the release, with its work item and the session that did it", async () => {
	const portal = await portalWithFirstTaskHeld();
	await portal.post(RELEASE_AP_1, { session: 2 });

	const { body } = await portal.get("/projects/AP/activity");

	const { at: _at, ...newest } = body.feed[0];
	assert.deepEqual(newest, {
		what: "item-released",
		item: "AP-1",
		itemTitle: "The first task",
		session: 2,
	});
});

test("the work item's history has the release", async () => {
	const portal = await portalWithFirstTaskHeld();
	await portal.post(RELEASE_AP_1, {});

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.history.map(({ kind }: { kind: string }) => kind),
		["item-created", "item-claimed", "item-released"],
	);
});
