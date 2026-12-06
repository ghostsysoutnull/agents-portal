import assert from "node:assert/strict";
import { test } from "node:test";
import { TelegramPortal } from "../telegram/telegram-portal.ts";

test("the address in the button of a connected page turns Telegram on, as the page then shows", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	const { portal } = scene;
	const before = await portal.getPage("/projects/AP/activity");
	const address =
		/data-telegram-address="([^"]*)"/.exec(before.text)?.[1] ?? "";

	const turn = await portal.postTo(address, { on: true });

	const after = await portal.getPage("/projects/AP/activity");
	assert.equal(turn.status, 200);
	assert.match(
		after.text,
		/<span class="mark blue tg-mark">.*Telegram on<\/span> <button class="switch on"[^>]*title="Turn off"/,
	);
	assert.match(
		after.text,
		/an API caller<\/td><td>[^\n]*switched Telegram on<\/td>/,
	);
});
