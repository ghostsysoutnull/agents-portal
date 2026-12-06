import assert from "node:assert/strict";
import { test } from "node:test";
import { TelegramPortal } from "../telegram/telegram-portal.ts";
import { BOT } from "../telegram/telegram-scene.ts";

// Since when the switch is on, in the Activity answer and in the answer of a
// turn: the time of the turn on, while it is on.

const SWITCH = "/projects/AP/telegram";

test("the Activity answer has the time of the turn on as onSince, and every other key as before", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	scene.portal.atMinute(5);
	await scene.portal.post(SWITCH, { on: true });
	scene.portal.atMinute(9);

	const { body } = await scene.portal.get("/projects/AP/activity");

	assert.deepEqual(body.telegram, {
		connected: true,
		on: true,
		onSince: "2026-12-04T12:05:00Z",
		bot: BOT,
	});
});

test("the answer of a turn on has its time as onSince", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	scene.portal.atMinute(5);

	const { body } = await scene.portal.post(SWITCH, { on: true });

	assert.equal(body.telegram.onSince, "2026-12-04T12:05:00Z");
});

test("a turn on when it is on answers the first turn's time", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	scene.portal.atMinute(5);
	await scene.portal.post(SWITCH, { on: true });
	scene.portal.atMinute(8);

	const { body } = await scene.portal.post(SWITCH, { on: true });

	assert.equal(body.telegram.onSince, "2026-12-04T12:05:00Z");
});

test("off after on: neither answer has onSince", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post(SWITCH, { on: true });

	const turned = await scene.portal.post(SWITCH, { on: false });
	const activity = await scene.portal.get("/projects/AP/activity");

	assert.deepEqual(
		[turned.body.telegram, activity.body.telegram],
		[
			{ connected: true, on: false, bot: BOT },
			{ connected: true, on: false, bot: BOT },
		],
	);
});
