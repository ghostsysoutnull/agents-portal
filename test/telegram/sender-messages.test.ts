import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { MORE_HAPPENED_LINE } from "../../src/telegram/what-happened-text.ts";
import { task } from "../api/portal.ts";
import { whatHappened } from "./message-text.ts";
import { SenderScene } from "./sender-scene.ts";
import { CHAT } from "./telegram-portal.ts";

// The sender of the messages for what happens, with a message a session tells
// the human. AP's session 1 took the lead at noon, and is found dead at half
// past twelve.

const TEXT = "The page is ready.\nLook at it under Help.";

async function tell(
	scene: SenderScene,
	text = TEXT,
	session = 1,
): Promise<void> {
	await scene.portal.post("/projects/AP/messages", { session, text });
}

function keptOf(scene: SenderScene): { readonly sent: readonly string[] } {
	const kept = JSON.parse(readFileSync(scene.sentFile().path(), "utf8"));
	return kept.AP;
}

test("a message is sent with its line and its text in an open quote, and it rings", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await tell(scene);

	await scene.pass();

	const text = whatHappened(`Session 1\n💬 told you\n${TEXT}`);
	assert.deepEqual(scene.messagesWithEntities(), [
		{
			chat_id: CHAT,
			text,
			entities: [
				{ type: "bold", offset: 0, length: "AP · Agents Portal".length },
				{ type: "bold", offset: text.indexOf("Session 1"), length: 9 },
				{
					type: "blockquote",
					offset: text.indexOf(TEXT),
					length: TEXT.length,
				},
			],
		},
	]);
});

test("a message rings the whole message it is sent in, with other lines", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await tell(scene, "Ready.");

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{
			chat_id: CHAT,
			text: whatHappened(
				"Session 1\n▶️ claimed AP-1 (The first task)",
				"💬 told you, on AP-1 (The first task)\nReady.",
			),
		},
	]);
});

test("two messages of one session at one time are two lines, each sent once", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await tell(scene, "First.");
	await tell(scene, "Second.");
	await scene.pass();
	scene.portal.atMinute(2);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n💬 told you\nFirst.", "💬 told you\nSecond."),
	]);
});

test("the key of a message sent has five parts, its number last", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await tell(scene);

	await scene.pass();

	assert.deepEqual(keptOf(scene).sent, [
		"2026-12-04T12:01:00Z|message-sent|1||1",
	]);
});

test("a line sent before, with its key kept in the shape of before, is not sent again", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	writeFileSync(
		scene.sentFile().path(),
		JSON.stringify({
			AP: {
				floor: "2026-12-04T11:01:00Z",
				lastPass: "2026-12-04T12:01:00Z",
				sent: ["2026-12-04T12:01:00Z|item-claimed|1|AP-1|"],
			},
		}),
	);
	scene.makeSenderAnew();
	scene.portal.atMinute(2);

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
});

test("a message told while the switch was off is not sent when it is turned on", async (context) => {
	const scene = await SenderScene.start(context);
	scene.portal.atMinute(1);
	await tell(scene);
	scene.portal.atMinute(2);
	await scene.turnOn();

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
});

test("a message an hour old at the pass is not sent, and the line says more happened", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await tell(scene);
	scene.portal.atMinute(61);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened(
			"Session 1\n⚠️ was found dead",
			"Session 2\n👋 took the lead",
			MORE_HAPPENED_LINE,
		),
	]);
});
