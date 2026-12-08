import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections, task } from "../api/portal.ts";
import { SenderScene } from "./sender-scene.ts";

// A message on Telegram names a session by its number alone, though the
// Activity answer it is written from has the session's name, until AP-182,
// a message on Telegram names a session with its name.

test("a claim by a named session is sent with the session's number alone", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "session names",
	});

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		"AP · Agents Portal\n\nSession 1\n▶️ claimed AP-1 (The first task)",
	]);
});

test("a handoff of a named session is sent with the session's number alone", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "session names",
	});
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		"AP · Agents Portal\n\nSession 1\n🏁 handed off\nWhat was done.",
	]);
});
