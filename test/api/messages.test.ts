import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections, Portal, task } from "./portal.ts";

const MESSAGES = "/projects/AP/messages";

const bySessionOne = { kind: "session", session: 1 };

const telling = { session: 1, text: "The page is ready." };

// The project AP with the tasks AP-1 and AP-2, and the sessions 1 and 2,
// opened at noon.
async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/items", task("The second task"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	return portal;
}

async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({ kind, actor }: { kind: string; actor: object }) => ({ kind, actor }),
	);
}

// The body's types

const MALFORMED_TELLINGS: ReadonlyArray<readonly [string, object]> = [
	["no session", { text: "The page is ready." }],
	["a session 0", { session: 0, text: "The page is ready." }],
	["a session as text", { session: "1", text: "The page is ready." }],
	["no text", { session: 1 }],
	["a text that is a number", { session: 1, text: 4 }],
];

for (const [what, body] of MALFORMED_TELLINGS) {
	test(`a message with ${what} is refused with 400, and nothing at all is recorded`, async () => {
		const portal = await portalWithProject();
		const before = await eventsOf(portal);

		const answer = await portal.post(MESSAGES, body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventsOf(portal), before);
	});
}

test("a field the address does not know is ignored", async () => {
	const portal = await portalWithProject();

	const answer = await portal.post(MESSAGES, { ...telling, item: "AP-2" });

	assert.equal(answer.status, 200);
	assert.equal("item" in answer.body.message, false);
});

// Telling: the refusals in their order

test("a message in a project that is not known is refused with 404, and nothing is recorded", async () => {
	const portal = await portalWithProject();
	const before = await eventsOf(portal);

	const answer = await portal.post("/projects/NO/messages", telling);

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"There is no project with the key NO: create it first.",
	);
	assert.deepEqual(await eventsOf(portal), before);
});

test("a message of a session that is not known is refused with 404 before what the text fits", async () => {
	const portal = await portalWithProject();
	const before = await eventsOf(portal);

	const answer = await portal.post(MESSAGES, { session: 9, text: "" });

	assert.deepEqual(answer, {
		status: 404,
		body: {
			refusal:
				"There is no session 9 in project AP: list the project's sessions.",
		},
	});
	assert.deepEqual(await eventsOf(portal), before);
});

test("a message of a session that has ended is refused with 409, and nothing is recorded", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventsOf(portal);

	const answer = await portal.post(MESSAGES, telling);

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /has handed off and ended/);
	assert.deepEqual(await eventsOf(portal), before);
});

const TEXTS_THAT_DO_NOT_FIT: ReadonlyArray<readonly [string, string]> = [
	[" \n", "The message's text is empty: write the message."],
	[
		"a".repeat(1_001),
		"The message's text is 1,001 characters long and the limit is 500: shorten it.",
	],
];

for (const [text, line] of TEXTS_THAT_DO_NOT_FIT) {
	test(`a text that does not fit is refused with 400 and its line, after the sign of life: ${line}`, async () => {
		const portal = await portalWithProject();
		const before = await eventsOf(portal);

		const answer = await portal.post(MESSAGES, { session: 1, text });

		assert.deepEqual(answer, { status: 400, body: { refusal: line } });
		assert.deepEqual((await eventsOf(portal)).slice(before.length), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}

// Telling: what is recorded

test("a message is recorded after the sign of life, and answered with its number", async () => {
	const portal = await portalWithProject();
	const before = await eventsOf(portal);

	const answer = await portal.post(MESSAGES, telling);

	assert.deepEqual(answer, {
		status: 200,
		body: {
			message: {
				number: 1,
				session: 1,
				text: "The page is ready.",
				toldAt: "2026-12-04T12:00:00Z",
			},
		},
	});
	assert.deepEqual((await eventsOf(portal)).slice(before.length), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "message-sent", actor: bySessionOne },
	]);
});

test("a message of a session that holds a work item is answered with the work item's id", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const answer = await portal.post(MESSAGES, telling);

	assert.equal(answer.body.message.item, "AP-2");
});

test("a session taken for dead that tells comes back, regains its work item, and the message has it", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(40);

	const answer = await portal.post(MESSAGES, telling);

	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
	assert.equal(answer.body.message.item, "AP-1");
});

// Reading

test("a project with no message answers an empty list", async () => {
	const portal = await portalWithProject();

	const answer = await portal.get(MESSAGES);

	assert.deepEqual(answer, { status: 200, body: { messages: [] } });
});

test("the messages of a project that is not known are refused with 404", async () => {
	const portal = await portalWithProject();

	const answer = await portal.get("/projects/NO/messages");

	assert.equal(answer.status, 404);
});

test("the messages are in the order of their numbers, each with its session's name and its work item's title now", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items/AP-1/claim", {
		session: 2,
		sessionName: "help pages",
	});
	await portal.post(MESSAGES, {
		session: 1,
		text: "First.\nWith a line break.",
	});
	portal.atMinute(3);
	await portal.post(MESSAGES, { session: 2, text: "Second." });
	await portal.post("/projects/AP/items/AP-1/edit", { title: "A new title" });

	const answer = await portal.get(MESSAGES);

	assert.deepEqual(answer.body.messages, [
		{
			number: 1,
			session: 1,
			text: "First.\nWith a line break.",
			toldAt: "2026-12-04T12:00:00Z",
		},
		{
			number: 2,
			session: 2,
			item: { id: "AP-1", title: "A new title" },
			text: "Second.",
			toldAt: "2026-12-04T12:03:00Z",
			sessionName: "help pages",
		},
	]);
});

test("a message keeps its work item after the work item is archived", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post(MESSAGES, telling);
	await portal.post("/projects/AP/items/AP-2/release", { session: 1 });
	const archived = await portal.post("/projects/AP/items/AP-2/archive", {});

	const answer = await portal.get(MESSAGES);

	assert.equal(archived.status, 200);
	assert.deepEqual(answer.body.messages[0].item, {
		id: "AP-2",
		title: "The second task",
	});
});
