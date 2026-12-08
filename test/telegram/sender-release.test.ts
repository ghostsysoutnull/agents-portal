import assert from "node:assert/strict";
import { test } from "node:test";
import { task } from "../api/portal.ts";
import { whatHappened } from "./message-text.ts";
import { SenderScene } from "./sender-scene.ts";
import { CHAT } from "./telegram-portal.ts";

// AP's session 1 took the lead at noon.

test("a release gets no message, as an archive gets none", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	scene.portal.atMinute(2);
	await scene.portal.post("/projects/AP/items/AP-1/release", { session: 1 });

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{
			chat_id: CHAT,
			text: whatHappened("Session 1\n▶️ claimed AP-1 (The first task)"),
			disable_notification: true,
		},
	]);
});
