import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import type { Portal } from "../api/portal.ts";
import { whatHappened } from "./message-text.ts";
import { SenderScene } from "./sender-scene.ts";
import { refused } from "./stand-in-telegram.ts";
import { KEY } from "./telegram-scene.ts";

// What a pass does when Telegram is not reached or refuses, and what the log
// says of it.

const TOO_MANY = refused(429, "Too Many Requests: retry after 5");

async function lead(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
}

// AP on at noon, and session 2 took the lead at minute 1.
async function sceneWithLead(context: TestContext): Promise<SenderScene> {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	scene.portal.forgetLoggedLines();
	return scene;
}

function telegramLines(scene: SenderScene): readonly string[] {
	return scene.loggedLines().filter((line) => line.includes("Telegram"));
}

// A line is matched whole: a pattern for a line with a time, whose time is a
// whole number of milliseconds, and a text for a line without one.
function assertLines(
	lines: readonly string[],
	expected: readonly (string | RegExp)[],
): void {
	assert.equal(lines.length, expected.length, lines.join("\n"));
	expected.forEach((line, index) => {
		if (typeof line === "string") {
			assert.equal(lines[index], line);
		} else {
			assert.match(lines[index] ?? "", line);
		}
	});
}

const NOT_READ_200 =
	/^Telegram was not reached for AP: the answer could not be read \(HTTP 200\), after \d+ ms$/;
const NOT_READ_502 =
	/^Telegram was not reached for AP: the answer could not be read \(HTTP 502\), after \d+ ms$/;
const CONNECTION_FAILED =
	/^Telegram was not reached for AP: the connection failed \(ECONNREFUSED\), after \d+ ms$/;

test("not reached: nothing is kept, and the next pass, reached, sends the same lines", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith("not json");
	await scene.pass();
	scene.forgetCalls();
	scene.replyAsSent();
	scene.portal.atMinute(2);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
	]);
});

test("not reached three times: the log has its line once, and once that it is reached again", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith("not json");
	await scene.pass();
	await scene.pass();
	await scene.pass();
	scene.replyAsSent();

	await scene.pass();
	await scene.pass();

	assertLines(telegramLines(scene), [
		NOT_READ_200,
		"Telegram is reached again for AP",
	]);
});

test("not reached three times: the one line has the first try's reason", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith("not json");
	await scene.pass();
	scene.replyWith({ status: 502, text: "Bad Gateway" });

	await scene.pass();
	await scene.pass();

	assertLines(telegramLines(scene), [NOT_READ_200]);
});

test("reached again, and then not reached: a second line, with its own reason", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith("not json");
	await scene.pass();
	scene.replyAsSent();
	await scene.pass();
	scene.portal.atMinute(2);
	await lead(scene.portal);
	scene.replyWith({ status: 502, text: "Bad Gateway" });

	await scene.pass();

	assertLines(telegramLines(scene), [
		NOT_READ_200,
		"Telegram is reached again for AP",
		NOT_READ_502,
	]);
});

test("not reached where nothing listens: the log has no key and no /bot", async (context) => {
	const scene = await sceneWithLead(context);
	await scene.telegram.stop();

	await scene.pass();

	assertLines(telegramLines(scene), [CONNECTION_FAILED]);
	assert.ok(scene.loggedLines().every((line) => !line.includes(KEY)));
	assert.ok(scene.loggedLines().every((line) => !line.includes("/bot")));
});

test("refused: the log has its line, the entries are not sent again, and the next new one is", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith(refused(400, "Bad Request: chat not found"));
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
	scene.portal.atMinute(2);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 3\n👋 took the lead"),
	]);
	assert.deepEqual(telegramLines(scene), [
		"Telegram refused the message for AP: 400 Bad Request: chat not found",
	]);
	assert.ok(scene.loggedLines().every((line) => !line.includes(KEY)));
});

test("refused for too many messages: as not reached, and the next pass sends the lines", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith(TOO_MANY);
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
	scene.portal.atMinute(2);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
	]);
	assert.deepEqual(telegramLines(scene), [
		"Telegram was not reached for AP: refused with 429",
		"Telegram is reached again for AP",
	]);
});

test("refused for too many messages, then not reached: the one line of the outage", async (context) => {
	const scene = await sceneWithLead(context);
	scene.replyWith(TOO_MANY);
	await scene.pass();
	scene.replyWith("not json");

	await scene.pass();

	assert.deepEqual(telegramLines(scene), [
		"Telegram was not reached for AP: refused with 429",
	]);
});
