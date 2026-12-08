import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { refused } from "../telegram/stand-in-telegram.ts";
import { CHAT, TelegramPortal } from "../telegram/telegram-portal.ts";
import { BOT, KEY } from "../telegram/telegram-scene.ts";
import { handoffSections, type Portal } from "./portal.ts";

const SWITCH = "/projects/AP/telegram";

const NOT_CONNECTED =
	'Telegram is not connected. Connect it with "bash tools/telegram.sh connect", from any folder of the repository.';

const bySessionOne = { kind: "session", session: 1 };
const byApiCaller = { kind: "api" };

type LoggedEvent = { kind: string; actor: object; details: object };

async function eventsOf(portal: Portal, project = "AP"): Promise<object[]> {
	const { body } = await portal.get(`/projects/${project}/events`);
	return body.events.map(({ kind, actor, details }: LoggedEvent) =>
		kind === "telegram-switched" ? { kind, actor, details } : { kind, actor },
	);
}

async function eventsAfter(
	portal: Portal,
	before: readonly object[],
): Promise<object[]> {
	return (await eventsOf(portal)).slice(before.length);
}

async function turnsOf(portal: Portal): Promise<object[]> {
	return (await eventsOf(portal)).filter(
		(event) => (event as LoggedEvent).kind === "telegram-switched",
	);
}

function sentTexts(scene: TelegramPortal): string[] {
	return scene.telegram
		.callsOf("sendMessage")
		.map((call) => call.body.text as string);
}

// A portal that is connected, with Telegram on for AP.
async function connectedAndOn(context: TestContext): Promise<TelegramPortal> {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post(SWITCH, { on: true });
	return scene;
}

// What the address takes

const MALFORMED_BODIES: ReadonlyArray<readonly [string, object]> = [
	["no on", { session: 1 }],
	['on as the text "true"', { on: "true", session: 1 }],
	["on as 1", { on: 1, session: 1 }],
	["on as null", { on: null, session: 1 }],
	["a session 0", { on: true, session: 0 }],
	["a session that is not whole", { on: true, session: 1.5 }],
	["a session as text", { on: true, session: "1" }],
];

for (const [what, body] of MALFORMED_BODIES) {
	test(`a turn with ${what} is refused with 400, before the sign of life`, async (context) => {
		const { portal } = await TelegramPortal.start(context);
		const before = await eventsOf(portal);

		const answer = await portal.post(SWITCH, body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventsOf(portal), before);
	});
}

test("a field the address does not know is ignored", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	const answer = await scene.portal.post(SWITCH, { on: true, slice: 1 });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.changed, true);
});

// Which refusal comes first

test("a project that is not known is refused with 404, with a session and without", async (context) => {
	const { portal } = await TelegramPortal.start(context);

	const withSession = await portal.post("/projects/NO/telegram", {
		on: true,
		session: 1,
	});
	const without = await portal.post("/projects/NO/telegram", { on: false });

	assert.deepEqual([withSession.status, without.status], [404, 404]);
	assert.match(without.body.refusal, /no project with the key NO/);
});

test("a body that does not fit is refused before a project that is not known", async (context) => {
	const { portal } = await TelegramPortal.start(context);

	const answer = await portal.post("/projects/NO/telegram", { on: "true" });

	assert.equal(answer.status, 400);
});

test("a session that is not known is refused with 404, and nothing is turned", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	const answer = await scene.portal.post(SWITCH, { on: true, session: 9 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
	assert.deepEqual(await turnsOf(scene.portal), []);
});

test("a session that has ended is refused with 409, and nothing is turned", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await scene.portal.post(SWITCH, { on: true, session: 1 });

	assert.equal(answer.status, 409);
	assert.deepEqual(await turnsOf(scene.portal), []);
	assert.deepEqual(sentTexts(scene), []);
});

test("a session taken for dead that turns the switch comes back, and the turn is its", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	scene.portal.atMinute(40);

	const answer = await scene.portal.post(SWITCH, { on: true, session: 1 });

	assert.deepEqual(answer.body.cameBack, {});
	assert.deepEqual(await turnsOf(scene.portal), [
		{ kind: "telegram-switched", actor: bySessionOne, details: { on: true } },
	]);
});

// What it does when connected

test("turning on records the turn, and sends the chat one message with the project's key and name", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	const answer = await scene.portal.post(SWITCH, { on: true, session: 1 });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			telegram: {
				connected: true,
				on: true,
				onSince: "2026-12-04T12:00:00Z",
				bot: BOT,
			},
			changed: true,
			message: "sent",
		},
	});
	assert.deepEqual(await turnsOf(scene.portal), [
		{ kind: "telegram-switched", actor: bySessionOne, details: { on: true } },
	]);
	assert.deepEqual(scene.telegram.calls, [
		{
			token: KEY,
			method: "sendMessage",
			body: {
				chat_id: CHAT,
				text: "Telegram is on for AP, Agents Portal.",
				entities: [{ type: "bold", offset: 19, length: 17 }],
			},
		},
	]);
});

test("turning off after on records the turn, and sends the message for off", async (context) => {
	const scene = await connectedAndOn(context);

	const answer = await scene.portal.post(SWITCH, { on: false });

	assert.deepEqual(answer.body, {
		telegram: { connected: true, on: false, bot: BOT },
		changed: true,
		message: "sent",
	});
	assert.deepEqual((await turnsOf(scene.portal)).at(-1), {
		kind: "telegram-switched",
		actor: byApiCaller,
		details: { on: false },
	});
	assert.deepEqual(sentTexts(scene), [
		"Telegram is on for AP, Agents Portal.",
		"Telegram is off for AP, Agents Portal.",
	]);
});

test("turning on when it is on changes nothing and sends nothing, and is still the session's sign of life", async (context) => {
	const scene = await connectedAndOn(context);
	const before = await eventsOf(scene.portal);

	const answer = await scene.portal.post(SWITCH, { on: true, session: 1 });

	assert.deepEqual(answer.body, {
		telegram: {
			connected: true,
			on: true,
			onSince: "2026-12-04T12:00:00Z",
			bot: BOT,
		},
		changed: false,
		message: "none",
	});
	assert.deepEqual(await eventsAfter(scene.portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
	assert.equal(sentTexts(scene).length, 1);
});

// What it does with no connection

test("turning on with no file is refused with 409, turns nothing and calls nothing, after the sign of life", async (context) => {
	const scene = await TelegramPortal.start(context);
	const before = await eventsOf(scene.portal);

	const answer = await scene.portal.post(SWITCH, { on: true, session: 1 });

	assert.deepEqual(answer, { status: 409, body: { refusal: NOT_CONNECTED } });
	assert.deepEqual(await eventsAfter(scene.portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
	assert.deepEqual(scene.telegram.calls, []);
});

test("turning on with a file that cannot be read is refused with 409", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.writeUnreadableFile();

	const answer = await scene.portal.post(SWITCH, { on: true });

	assert.deepEqual(answer, { status: 409, body: { refusal: NOT_CONNECTED } });
	assert.deepEqual(await turnsOf(scene.portal), []);
	assert.deepEqual(scene.telegram.calls, []);
});

test("turning off when never turned, with no file, changes nothing", async (context) => {
	const { portal } = await TelegramPortal.start(context);

	const answer = await portal.post(SWITCH, { on: false });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			telegram: { connected: false, on: false },
			changed: false,
			message: "none",
		},
	});
});

test("turning on when it is on, with the file removed since, is refused with 409", async (context) => {
	const scene = await connectedAndOn(context);
	scene.disconnect();

	const answer = await scene.portal.post(SWITCH, { on: true });

	assert.deepEqual(answer, { status: 409, body: { refusal: NOT_CONNECTED } });
	assert.equal((await turnsOf(scene.portal)).length, 1);
});

test("turning off when on, with the file removed since, is recorded and sends nothing", async (context) => {
	const scene = await connectedAndOn(context);
	scene.disconnect();

	const answer = await scene.portal.post(SWITCH, { on: false });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			telegram: { connected: false, on: false },
			changed: true,
			message: "none",
		},
	});
	assert.equal((await turnsOf(scene.portal)).length, 2);
	assert.equal(sentTexts(scene).length, 1);
});

// When the message fails

test("a message Telegram refuses leaves the turn recorded, and is logged in one line without the key", async (context) => {
	const scene = await TelegramPortal.start(context, () =>
		refused(403, "Forbidden: bot was blocked by the user"),
	);
	scene.connect();
	scene.portal.forgetLoggedLines();

	const answer = await scene.portal.post(SWITCH, { on: true });

	assert.deepEqual([answer.status, answer.body.message], [200, "refused"]);
	assert.equal((await turnsOf(scene.portal)).length, 1);
	const telegramLines = scene.portal
		.loggedLines()
		.filter((line) => line.includes("Telegram"));
	assert.deepEqual(telegramLines.map(withoutClockTime), [
		"Telegram refused the message for AP: 403 Forbidden: bot was blocked by the user",
	]);
	assert.ok(scene.portal.loggedLines().every((line) => !line.includes(KEY)));
	assert.ok(
		scene.portal
			.loggedLines()
			.every((line) => !line.includes(scene.telegram.url())),
	);
});

test("a message that does not reach Telegram leaves the turn recorded, and is logged in one line without the key", async (context) => {
	const scene = await TelegramPortal.startUnreached(context);
	scene.connect();
	scene.portal.forgetLoggedLines();

	const answer = await scene.portal.post(SWITCH, { on: true });

	assert.deepEqual([answer.status, answer.body.message], [200, "not-reached"]);
	assert.equal((await turnsOf(scene.portal)).length, 1);
	const telegramLines = scene.portal
		.loggedLines()
		.filter((line) => line.includes("Telegram"));
	assert.equal(telegramLines.length, 1);
	assert.match(
		withoutClockTime(telegramLines[0] ?? ""),
		/^Telegram was not reached for AP: the connection failed \(ECONNREFUSED\), after \d+ ms$/,
	);
	assert.ok(scene.portal.loggedLines().every((line) => !line.includes(KEY)));
	assert.ok(
		scene.portal
			.loggedLines()
			// The stand-in is stopped and has no address to ask for: every
			// call to Telegram has "/bot" and the key in its address.
			.every((line) => !line.includes("/bot")),
	);
});

test("a message refused for too many messages is logged as a refusal", async (context) => {
	const scene = await TelegramPortal.start(context, () =>
		refused(429, "Too Many Requests: retry after 5"),
	);
	scene.connect();
	scene.portal.forgetLoggedLines();

	await scene.portal.post(SWITCH, { on: true });

	const telegramLines = scene.portal
		.loggedLines()
		.filter((line) => line.includes("Telegram"));
	assert.deepEqual(telegramLines.map(withoutClockTime), [
		"Telegram refused the message for AP: 429 Too Many Requests: retry after 5",
	]);
});

function withoutClockTime(line: string): string {
	return line.replace(/^\S+ /, "");
}

// Each project has its own switch

test("turning one project leaves the other's switch as it was", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	await scene.portal.post(SWITCH, { on: true });

	const { body } = await scene.portal.get("/projects/XY/activity");
	assert.equal(body.telegram.on, false);
	assert.deepEqual(await eventsOf(scene.portal, "XY"), [
		{ kind: "project-created", actor: byApiCaller },
	]);
});
