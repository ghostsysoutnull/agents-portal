import assert from "node:assert/strict";
import { test } from "node:test";
import { TelegramPortal } from "../telegram/telegram-portal.ts";
import { BOT } from "../telegram/telegram-scene.ts";
import { Portal } from "./portal.ts";

const ACTIVITY = "/projects/AP/activity";
const SWITCH = "/projects/AP/telegram";

async function telegramOf(portal: Portal): Promise<object> {
	const { body } = await portal.get(ACTIVITY);
	return body.telegram;
}

test("connected and off: the answer has the bot", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	assert.deepEqual(await telegramOf(scene.portal), {
		connected: true,
		on: false,
		bot: BOT,
	});
});

test("connected and on: the answer has the bot", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post(SWITCH, { on: true });

	assert.deepEqual(await telegramOf(scene.portal), {
		connected: true,
		on: true,
		onSince: "2026-12-04T12:00:00Z",
		bot: BOT,
	});
});

test("not connected and off: the answer has no bot", async (context) => {
	const { portal } = await TelegramPortal.start(context);

	assert.deepEqual(await telegramOf(portal), { connected: false, on: false });
});

test("not connected and on, once the file is removed: the answer has no bot", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post(SWITCH, { on: true });
	scene.disconnect();

	assert.deepEqual(await telegramOf(scene.portal), {
		connected: false,
		on: true,
		onSince: "2026-12-04T12:00:00Z",
	});
});

test("a file that cannot be read is not connected", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.writeUnreadableFile();

	assert.deepEqual(await telegramOf(scene.portal), {
		connected: false,
		on: false,
	});
});

test("the file is read anew for each answer", async (context) => {
	const scene = await TelegramPortal.start(context);
	const before = await telegramOf(scene.portal);

	scene.connect();

	assert.deepEqual(
		[before, await telegramOf(scene.portal)],
		[
			{ connected: false, on: false },
			{ connected: true, on: false, bot: BOT },
		],
	);
});

test("with telegram, every other key of the answer is as it was", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();

	const { body } = await scene.portal.get("/projects/XY/activity");

	assert.deepEqual(body, {
		asOf: "2026-12-04T12:00:00Z",
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
		telegram: { connected: true, on: false, bot: BOT },
	});
});

test("with nothing handed to the API, nothing is connected", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	assert.deepEqual(await telegramOf(portal), { connected: false, on: false });
});

test("the feed has a turn, with on and who turned it", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post(SWITCH, { on: true, session: 1 });

	const { body } = await scene.portal.get(ACTIVITY);

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "telegram-switched",
		session: 1,
		on: true,
	});
});
