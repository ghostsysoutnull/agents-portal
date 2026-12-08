import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { SenderScene } from "../telegram/sender-scene.ts";
import { refused, type TelegramReply } from "../telegram/stand-in-telegram.ts";
import { TelegramPortal } from "../telegram/telegram-portal.ts";
import { BOT } from "../telegram/telegram-scene.ts";
import type { Portal } from "./portal.ts";

// Since when a project's tries to send do not reach Telegram, in the
// Activity answer: set by a try not reached, taken away by a try reached and
// by a turn that changes the switch.

const NOT_REACHED: TelegramReply = "not json";
const TOO_MANY = refused(429, "Too Many Requests: retry after 5");
const FORBIDDEN = refused(403, "Forbidden: bot was blocked by the user");

// What the answer has when no time is set.
const NONE = "none";

async function activityTelegram(portal: Portal, project = "AP") {
	const { body } = await portal.get(`/projects/${project}/activity`);
	return body.telegram;
}

async function notReachedSince(portal: Portal, project = "AP") {
	return (await activityTelegram(portal, project)).notReachedSince ?? NONE;
}

async function turn(portal: Portal, on: boolean, project = "AP") {
	return portal.post(`/projects/${project}/telegram`, { on });
}

async function lead(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
}

// AP on at noon with its message answered, and something new to send at
// minute 1.
async function sceneWithLead(context: TestContext): Promise<SenderScene> {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	return scene;
}

// As sceneWithLead, with a pass not reached at minute 2.
async function sceneNotReached(context: TestContext): Promise<SenderScene> {
	const scene = await sceneWithLead(context);
	scene.portal.atMinute(2);
	scene.replyWith(NOT_REACHED);
	await scene.pass();
	return scene;
}

test("connected and on, with no pass tried yet: no notReachedSince", async (context) => {
	const scene = await SenderScene.start(context);

	await scene.turnOn();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

test("a pass not reached sets the clock's time at its end", async (context) => {
	const scene = await sceneNotReached(context);

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:02:00Z");
});

test("a second pass not reached, later, leaves the first time", async (context) => {
	const scene = await sceneNotReached(context);
	scene.portal.atMinute(3);

	await scene.pass();

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:02:00Z");
});

test("a pass answered after a pass not reached takes the time away", async (context) => {
	const scene = await sceneNotReached(context);
	scene.replyAsSent();
	scene.portal.atMinute(3);

	await scene.pass();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

test("a pass refused for too many messages sets the time", async (context) => {
	const scene = await sceneWithLead(context);
	scene.portal.atMinute(2);
	scene.replyWith(TOO_MANY);

	await scene.pass();

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:02:00Z");
});

test("a pass refused with another code after a pass not reached takes the time away", async (context) => {
	const scene = await sceneNotReached(context);
	scene.replyWith(FORBIDDEN);
	scene.portal.atMinute(3);

	await scene.pass();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

const TURN_ON_CASES: ReadonlyArray<readonly [string, TelegramReply, string]> = [
	["not reached", NOT_REACHED, "2026-12-04T12:04:00Z"],
	["refused for too many messages", TOO_MANY, "2026-12-04T12:04:00Z"],
	["refused with another code", FORBIDDEN, NONE],
];

for (const [name, reply, expected] of TURN_ON_CASES) {
	test(`a turn on whose message is ${name}: ${expected === NONE ? "no time" : "the time of the turn"}`, async (context) => {
		const scene = await SenderScene.start(context);
		scene.portal.atMinute(4);
		scene.replyWith(reply);

		await turn(scene.portal, true);

		assert.equal(await notReachedSince(scene.portal), expected);
	});
}

test("not reached, then the switch turned off: no time in the answer", async (context) => {
	const scene = await sceneNotReached(context);

	await scene.turnOff();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

test("not reached, turned off, then on again with its message answered: no time", async (context) => {
	const scene = await sceneNotReached(context);
	await scene.turnOff();
	scene.replyAsSent();

	await scene.turnOn();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

test("not reached, turned off and on with both messages not reached: the time of the turn on", async (context) => {
	const scene = await sceneNotReached(context);
	scene.portal.atMinute(3);
	await turn(scene.portal, false);
	scene.portal.atMinute(5);

	await turn(scene.portal, true);

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:05:00Z");
});

test("not reached, then the connection's file removed: no time in the answer", async (context) => {
	const scene = await sceneNotReached(context);

	scene.disconnect();

	assert.equal(await notReachedSince(scene.portal), NONE);
});

test("not reached, the connection's file removed and written again: the time is there again", async (context) => {
	const scene = await sceneNotReached(context);
	scene.disconnect();

	scene.connect();

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:02:00Z");
});

test("a turn on not reached, then a pass with nothing to say: the time stays", async (context) => {
	const scene = await SenderScene.start(context);
	scene.portal.atMinute(4);
	scene.replyWith(NOT_REACHED);
	await turn(scene.portal, true);
	scene.portal.atMinute(5);

	await scene.pass();

	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:04:00Z");
});

test("not reached, then a turn on that changes nothing: the time stays", async (context) => {
	const scene = await sceneNotReached(context);
	scene.portal.atMinute(3);

	const { body } = await turn(scene.portal, true);

	assert.equal(body.changed, false);
	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:02:00Z");
});

test("two projects on, one not reached: the other has no time", async (context) => {
	const scene = await SenderScene.start(context);
	scene.replyWith(NOT_REACHED);
	await turn(scene.portal, true, "AP");
	scene.replyAsSent();

	await turn(scene.portal, true, "XY");

	assert.deepEqual(
		[
			await notReachedSince(scene.portal, "AP"),
			await notReachedSince(scene.portal, "XY"),
		],
		["2026-12-04T12:00:00Z", NONE],
	);
});

test("a portal made anew over the same record and files: no time", async (context) => {
	const scene = await TelegramPortal.start(context, () => NOT_REACHED);
	scene.connect();
	await turn(scene.portal, true);
	assert.equal(await notReachedSince(scene.portal), "2026-12-04T12:00:00Z");

	const portal = scene.portalAnew();

	assert.deepEqual(await activityTelegram(portal), {
		connected: true,
		on: true,
		onSince: "2026-12-04T12:00:00Z",
		bot: BOT,
	});
});

test("the answer of a turn has no notReachedSince, also when its message is not reached", async (context) => {
	const scene = await SenderScene.start(context);
	scene.replyWith(NOT_REACHED);

	const { body } = await turn(scene.portal, true);

	assert.deepEqual(body.telegram, {
		connected: true,
		on: true,
		onSince: "2026-12-04T12:00:00Z",
		bot: BOT,
	});
});

test("with notReachedSince, every other key of the Activity answer stays as it was", async (context) => {
	const scene = await sceneNotReached(context);

	const { body } = await scene.portal.get("/projects/AP/activity");

	assert.deepEqual(Object.keys(body), [
		"asOf",
		"sessions",
		"deadSessions",
		"feed",
		"work",
		"questions",
		"telegram",
	]);
	assert.deepEqual(body.telegram, {
		connected: true,
		on: true,
		onSince: "2026-12-04T12:00:00Z",
		bot: BOT,
		notReachedSince: "2026-12-04T12:02:00Z",
	});
});

const POLL_MS = 5;
// Far longer than a few passes take.
const GIVE_UP_MS = 5_000;

async function waitForNotReachedSince(portal: Portal): Promise<string> {
	const givenUpAt = performance.now() + GIVE_UP_MS;
	let since = await notReachedSince(portal);
	while (since === NONE && performance.now() < givenUpAt) {
		await delay(POLL_MS);
		since = await notReachedSince(portal);
	}
	return since;
}

test("through the portal's own timer, a pass not reached sets the time with no pass called by hand", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await turn(scene.portal, true);
	await scene.telegram.stop();
	scene.portal.atMinute(1);
	await lead(scene.portal);

	scene.portal.telegramTimer().start();
	const since = await waitForNotReachedSince(scene.portal);
	scene.portal.telegramTimer().stop();

	assert.equal(since, "2026-12-04T12:01:00Z");
});
