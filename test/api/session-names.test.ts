import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;

const NAME_TOO_LONG =
	"The session's name does not fit: it is 31 characters long and the limit is 30. Fix it and claim again.";

function claim(portal: Portal, item: string, body: object) {
	return portal.post(`/projects/AP/items/${item}/claim`, body);
}

async function nameOf(portal: Portal, session: number): Promise<unknown> {
	const { body } = await portal.get(`/projects/AP/sessions/${session}`);
	return body.session.name;
}

async function holderOf(portal: Portal, item: string): Promise<unknown> {
	const { body } = await portal.get("/projects/AP/briefing");
	return body.briefing.claims.find(({ id }: { id: string }) => id === item)
		?.heldBy;
}

test("a claim with a name names the session and answers with the name", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await claim(portal, "AP-1", {
		session: 1,
		sessionName: "session names",
	});

	assert.equal(status, 200);
	assert.equal(body.sessionName, "session names");
	assert.equal(await nameOf(portal, 1), "session names");
});

test("a claim without a name by a session with none answers with no sessionName", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await claim(portal, "AP-1", { session: 1 });

	assert.deepEqual(Object.keys(body), ["item", "notes"]);
});

test("a claim without a name by a named session answers with the name it has", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 1, sessionName: "session names" });

	const { body } = await claim(portal, "AP-2", { session: 1 });

	assert.equal(body.sessionName, "session names");
});

test("a claim with a name adds session-named right before item-claimed", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	await claim(portal, "AP-1", { session: 1, sessionName: "session names" });

	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"session-seen",
		"session-named",
		"item-claimed",
	]);
});

test("a new work item claimed with a name names the session", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.post("/projects/AP/items", {
		...task("Found on the way"),
		session: 1,
		claim: true,
		sessionName: "session names",
	});

	assert.equal(body.sessionName, "session names");
	assert.equal(await holderOf(portal, body.item.id), 1);
	assert.equal(await nameOf(portal, 1), "session names");
});

test("a new work item with a session and no claim answers with the session's name", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 1, sessionName: "session names" });

	const { body } = await portal.post("/projects/AP/items", {
		...task("Found on the way"),
		session: 1,
	});

	assert.equal(body.sessionName, "session names");
});

test("a new work item with no session answers with no sessionName", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.post("/projects/AP/items", task("A task"));

	assert.deepEqual(Object.keys(body), ["item", "notes"]);
});

for (const [what, extra] of [
	["no claim", {}],
	["claim false", { claim: false }],
] as const) {
	test(`a new work item with a name and ${what} is refused, and creates nothing`, async () => {
		const portal = await portalWithTwoSessions();

		const { status, body } = await portal.post("/projects/AP/items", {
			...task("Found on the way"),
			session: 1,
			sessionName: "session names",
			...extra,
		});

		assert.equal(status, 400);
		assert.match(body.refusal, /"sessionName": a name comes with a claim/);
		assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
	});
}

test("a name that is not a string is refused at the door", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await claim(portal, "AP-1", {
		session: 1,
		sessionName: 5,
	});

	assert.equal(status, 400);
	assert.match(body.refusal, /^The input does not fit at "sessionName"/);
});

test("a name that does not fit is refused with 400 in the record's words, and claims nothing", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await claim(portal, "AP-1", {
		session: 1,
		sessionName: "a".repeat(31),
	});

	assert.deepEqual(
		{ status, body },
		{ status: 400, body: { refusal: NAME_TOO_LONG } },
	);
	assert.equal(await holderOf(portal, "AP-1"), undefined);
	assert.equal(await nameOf(portal, 1), undefined);
});

for (const [what, name, problem] of [
	["spaces alone", "   ", "it starts or ends with a space"],
	["a line break at its end", "session names\n", "it has a line break"],
] as const) {
	test(`a name of ${what} is refused`, async () => {
		const portal = await portalWithTwoSessions();

		const { body } = await claim(portal, "AP-1", {
			session: 1,
			sessionName: name,
		});

		assert.equal(
			body.refusal,
			`The session's name does not fit: ${problem}. Fix it and claim again.`,
		);
	});
}

test("a new work item claimed with a name that does not fit is refused, and creates nothing", async () => {
	const portal = await portalWithTwoSessions();

	const { status } = await portal.post("/projects/AP/items", {
		...task("Found on the way"),
		session: 1,
		claim: true,
		sessionName: 'the "tab" title',
	});

	assert.equal(status, 400);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});

test("a session that does not exist is refused before its name is judged", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await claim(portal, "AP-1", {
		session: 3,
		sessionName: "",
	});

	assert.equal(status, 404);
	assert.match(body.refusal, /session 3/i);
});

test("a session that has ended is refused before its name is judged", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const { status } = await claim(portal, "AP-1", {
		session: 1,
		sessionName: "",
	});

	assert.equal(status, 409);
});

test("a work item that does not exist is refused before the name is judged", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await claim(portal, "AP-9", {
		session: 1,
		sessionName: "",
	});

	assert.equal(status, 404);
	assert.match(body.refusal, /AP-9/);
});

test("a work item of another project is refused before the name is judged", async () => {
	const portal = await portalWithTwoSessions();

	const { status } = await claim(portal, "XY-1", {
		session: 1,
		sessionName: "",
	});

	assert.equal(status, 404);
});

test("a claim in an unknown project with a name that does not fit is refused for the project", async () => {
	const portal = await portalWithTwoSessions();

	const { status, body } = await portal.post("/projects/ZZ/items/ZZ-1/claim", {
		session: 1,
		sessionName: "",
	});

	assert.equal(status, 404);
	assert.match(body.refusal, /ZZ/);
});

test("a session taken for dead that comes back with a name that does not fit is live again and has its claim back", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const { status, body } = await claim(portal, "AP-2", {
		session: 1,
		sessionName: "",
	});

	assert.equal(status, 400);
	assert.deepEqual(body.cameBack, { item: "AP-1", regained: true });
	const { body: read } = await portal.get("/projects/AP/sessions/1");
	assert.equal(read.session.state, "live");
	assert.equal("name" in read.session, false);
});

test("a name is given to the session of the project claimed in, not to the same number in another", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/XY/lead", { agent: "Claude Code" });

	await claim(portal, "AP-1", { session: 1, sessionName: "session names" });

	const { body } = await portal.get("/projects/XY/sessions/1");
	assert.equal("name" in body.session, false);
});

test("a claim on a work item another session holds names the holder with its name", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 2, sessionName: "telegram answers" });

	const { status, body } = await claim(portal, "AP-1", { session: 1 });

	assert.equal(status, 409);
	assert.equal(
		body.refusal,
		'Work item AP-1 is held by session 2 "telegram answers": claim another work item, or ask that session to finish or hand off.',
	);
});

test("the sessions of a project have their names, and none for a session with none", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 2, sessionName: "session names" });

	const { body } = await portal.get("/projects/AP/sessions");

	assert.deepEqual(
		body.sessions.map((session: object) => "name" in session),
		[false, true],
	);
	assert.equal(body.sessions[1].name, "session names");
});

test("a work item's claims each have the name of their session, and none for a session with none", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 1 });
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	await claim(portal, "AP-1", { session: 2, sessionName: "session names" });

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.claims.map(({ session, sessionName }: Record<string, unknown>) => ({
			session,
			sessionName,
		})),
		[
			{ session: 1, sessionName: undefined },
			{ session: 2, sessionName: "session names" },
		],
	);
	assert.equal("sessionName" in body.claims[0], false);
});

// Session 2 named and holding AP-1, session 1 named and found dead, and the
// last handoff by session 3, named.
async function portalWithNamesEverywhere(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-2", { session: 1, sessionName: "feed groups" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items", {
		...task("Design docs"),
		session: 3,
		claim: true,
		sessionName: "design docs",
	});
	await portal.post("/projects/AP/sessions/3/handoff", handoffSections());
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await claim(portal, "AP-1", { session: 2, sessionName: "telegram answers" });
	return portal;
}

test("the briefing names the holder, the dead session and the last handoff's session", async () => {
	const portal = await portalWithNamesEverywhere();

	const { body } = await portal.get("/projects/AP/briefing");

	const { claims, deadSessions, lastHandoff } = body.briefing;
	assert.deepEqual(
		claims.map(({ id, heldByName }: Record<string, unknown>) => ({
			id,
			heldByName,
		})),
		[{ id: "AP-1", heldByName: "telegram answers" }],
	);
	assert.deepEqual(
		deadSessions.map(({ session, name }: Record<string, unknown>) => ({
			session,
			name,
		})),
		[{ session: 1, name: "feed groups" }],
	);
	assert.equal(lastHandoff.sessionName, "design docs");
});

test("the handoffs of a project are as before, with no sessionName", async () => {
	const portal = await portalWithNamesEverywhere();

	const { body } = await portal.get("/projects/AP/handoffs");

	assert.deepEqual(
		body.handoffs.map((handoff: object) => "sessionName" in handoff),
		[false],
	);
});

test("the project's answer names its live, dead and recent sessions and its last handoff's session", async () => {
	const portal = await portalWithNamesEverywhere();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(
		body.sessions.map(
			({ session }: { session: { name: string } }) => session.name,
		),
		["telegram answers"],
	);
	assert.deepEqual(
		body.deadSessions.map(({ name }: { name: string }) => name),
		["feed groups"],
	);
	assert.equal(body.lastHandoff.sessionName, "design docs");
	assert.deepEqual(
		body.recentSessions.map(
			({ session }: { session: { name: string } }) => session.name,
		),
		["design docs", "telegram answers", "feed groups"],
	);
});

test("the project's started items name the holder beside its number", async () => {
	const portal = await portalWithNamesEverywhere();

	const { body } = await portal.get("/projects/AP");

	const started = body.startedItems.find(
		({ id }: { id: string }) => id === "AP-1",
	);
	assert.deepEqual(started, {
		id: "AP-1",
		kind: "task",
		title: "The first task",
		heldBy: 2,
		heldByName: "telegram answers",
	});
});

test("the activity's answer names its live and dead sessions", async () => {
	const portal = await portalWithNamesEverywhere();

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.sessions.map(
			({ session }: { session: { name: string } }) => session.name,
		),
		["telegram answers"],
	);
	assert.deepEqual(
		body.deadSessions.map(({ name }: { name: string }) => name),
		["feed groups"],
	);
});
