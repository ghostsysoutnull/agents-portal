import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { type TestContext, test } from "node:test";
import { SentFile } from "../../src/telegram/sent-file.ts";
import type { Portal } from "../api/portal.ts";
import { whatHappened } from "./message-text.ts";
import { SenderScene } from "./sender-scene.ts";

// What the sender keeps of what it sent, in the file beside the record.

async function lead(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
}

// AP on at noon, session 2 took the lead at minute 1, and a pass sent it.
async function sceneAfterOneSend(context: TestContext): Promise<SenderScene> {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	await scene.pass();
	scene.forgetCalls();
	return scene;
}

function fileOf(scene: SenderScene): unknown {
	return JSON.parse(readFileSync(scene.sentFile().path(), "utf8"));
}

test("the file is named after the record's file, beside it", () => {
	assert.equal(
		SentFile.besideRecord("/srv/data/portal.sqlite").path(),
		"/srv/data/portal.telegram-sent.json",
	);
});

test("after a message is sent the file holds the project's floor, last pass and the key of each entry sent", async (context) => {
	const scene = await sceneAfterOneSend(context);

	assert.deepEqual(fileOf(scene), {
		AP: {
			floor: "2026-12-04T11:01:00Z",
			lastPass: "2026-12-04T12:01:00Z",
			sent: ["2026-12-04T12:01:00Z|session-took-lead|2||"],
		},
	});
});

const UNREADABLE: ReadonlyArray<readonly [string, (path: string) => void]> = [
	["missing", (path) => rmSync(path)],
	["not JSON", (path) => writeFileSync(path, "not JSON")],
	[
		"of another shape",
		(path) => writeFileSync(path, JSON.stringify({ AP: { sent: "all" } })),
	],
];

for (const [what, spoil] of UNREADABLE) {
	test(`a file that is ${what} keeps nothing: what was sent is sent again`, async (context) => {
		const scene = await sceneAfterOneSend(context);
		spoil(scene.sentFile().path());
		scene.makeSenderAnew();
		scene.portal.atMinute(2);

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), [
			whatHappened("Session 2\n👋 took the lead"),
		]);
	});
}

test("a file that cannot be written: the message is sent once, and the log has its line once", async (context) => {
	const scene = await SenderScene.start(context);
	const path = scene.sentFile().path();
	mkdirSync(path);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	scene.portal.forgetLoggedLines();
	await scene.pass();
	scene.portal.atMinute(2);
	await lead(scene.portal);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
		whatHappened("Session 3\n👋 took the lead"),
	]);
	assert.deepEqual(
		scene.loggedLines().filter((line) => line.includes("Telegram")),
		[`What was sent to Telegram could not be kept: ${path}`],
	);
});

// The last pass the file holds for AP after a quiet pass at so long after
// minute 1, the time of the pass that sent.
async function lastPassKeptAfterQuietPass(
	context: TestContext,
	later: Temporal.DurationLike,
): Promise<string> {
	const scene = await sceneAfterOneSend(context);
	scene.portal.atTimeAfterNoon(
		Temporal.Duration.from({ minutes: 1 }).add(later),
	);
	await scene.pass();
	const kept = fileOf(scene) as { AP: { lastPass: string } };
	return kept.AP.lastPass;
}

const QUIET_PASSES: ReadonlyArray<
	readonly [string, Temporal.DurationLike, string]
> = [
	["a minute after the last write is not written", { minutes: 1 }, "12:01:00"],
	[
		"a minute and a second after the last write is written",
		{ minutes: 1, seconds: 1 },
		"12:02:01",
	],
];

for (const [what, later, kept] of QUIET_PASSES) {
	test(`a pass with nothing to say ${what}`, async (context) => {
		assert.equal(
			await lastPassKeptAfterQuietPass(context, later),
			`2026-12-04T${kept}Z`,
		);
	});
}

test("two passes with nothing to say within a minute write the file at most once", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.pass();
	const first = fileOf(scene);
	scene.portal.atTimeAfterNoon({ minutes: 1, seconds: 30 });

	await scene.pass();

	assert.deepEqual(fileOf(scene), first);
});
