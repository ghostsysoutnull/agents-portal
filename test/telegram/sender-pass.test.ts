import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { MORE_HAPPENED_LINE } from "../../src/telegram/project-pass.ts";
import { type Portal, task } from "../api/portal.ts";
import {
	commitId,
	main,
	originMain,
	sendState,
	stateCommit,
} from "../api/repository-states.ts";
import { SenderScene } from "./sender-scene.ts";
import { CHAT } from "./telegram-portal.ts";

// One pass of the sender over a portal in the test. AP's session 1 took the
// lead at noon.

async function lead(portal: Portal, project = "AP"): Promise<void> {
	await portal.post(`/projects/${project}/lead`, { agent: "Claude Code" });
}

async function leads(portal: Portal, count: number): Promise<void> {
	for (let made = 0; made < count; made++) {
		await lead(portal);
	}
}

// What a session's lead reads, such as "AP · session 2 took the lead".
function tookLead(session: number, project = "AP"): string {
	return `${project} · session ${session} took the lead`;
}

test("with no connection nothing is sent, and no file is written", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.disconnect();
	scene.portal.atMinute(1);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
	assert.equal(existsSync(scene.sentFile().path()), false);
});

test("with a connection's file that cannot be read nothing is sent, and no file is written", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.writeUnreadableConnection();
	scene.portal.atMinute(1);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
	assert.equal(existsSync(scene.sentFile().path()), false);
});

test("with the switch off nothing is sent, though things happened", async (context) => {
	const scene = await SenderScene.start(context);
	scene.portal.atMinute(1);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
});

test("what happened before the turn on is not sent, and neither is an entry at exactly its time", async (context) => {
	const scene = await SenderScene.start(context);
	scene.portal.atMinute(1);
	await lead(scene.portal);
	scene.portal.atMinute(2);
	await lead(scene.portal);
	await scene.turnOn();
	scene.portal.atMinute(3);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(4)]);
});

test("a first pass with few entries says nothing of more having happened", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await leads(scene.portal, 2);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [`${tookLead(2)}\n${tookLead(3)}`]);
});

test("a claim, a finish with its closing note and a push in one pass are one silent message, in order", async (context) => {
	const scene = await SenderScene.start(context);
	const commit = commitId("c1");
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await sendState(scene.portal, [stateCommit(commit, [])], [main(commit)]);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	scene.portal.atMinute(2);
	await scene.portal.post("/projects/AP/items/AP-1/finish", {
		session: 1,
		closingNote: "The task is done.",
	});
	scene.portal.atMinute(3);
	await sendState(scene.portal, [], [main(commit), originMain(commit)]);

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{
			chat_id: CHAT,
			text: [
				"AP · session 1 claimed AP-1 (The first task)",
				"AP · session 1 finished AP-1 (The first task)",
				"   The task is done.",
				"AP · 1 commit was pushed to origin/main",
			].join("\n"),
			disable_notification: true,
		},
	]);
});

test("a session found dead rings, with another entry in the same message", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(29);
	await lead(scene.portal);
	scene.portal.atMinute(31);

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{
			chat_id: CHAT,
			text: `${tookLead(2)}\nAP · session 1 was found dead`,
		},
	]);
});

test("a second pass with nothing new sends nothing", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	await scene.pass();
	scene.forgetCalls();
	scene.portal.atMinute(2);

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
});

test("a sender made anew over the same file sends nothing twice", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	await scene.pass();
	scene.forgetCalls();
	scene.makeSenderAnew();
	scene.portal.atMinute(2);
	await lead(scene.portal);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(3)]);
});

test("two entries of one time and kind for different work items are both sent", async (context) => {
	const scene = await SenderScene.start(context);
	await lead(scene.portal);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.portal.post("/projects/AP/items", task("The second task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await scene.portal.post("/projects/AP/items/AP-2/claim", { session: 2 });

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		"AP · session 1 claimed AP-1 (The first task)\nAP · session 2 claimed AP-2 (The second task)",
	]);
});

// XY has no session, so that none is found dead in the hour.
async function fileDefectInXY(portal: Portal): Promise<void> {
	await portal.post("/projects/XY/items", {
		kind: "defect",
		title: "The switch forgets its turn",
		description: "",
	});
}

const DEFECT_IN_XY =
	"XY · an API caller filed the defect XY-1 (The switch forgets its turn)";

test("an entry an hour old or more is late: one line says more happened, the message rings, and it is never sent", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn("XY");
	scene.portal.atMinute(1);
	await fileDefectInXY(scene.portal);
	scene.portal.atMinute(62);
	await scene.pass();
	scene.portal.atMinute(63);

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{ chat_id: CHAT, text: MORE_HAPPENED_LINE },
	]);
});

const AGES: ReadonlyArray<readonly [string, Temporal.DurationLike, string]> = [
	["exactly one hour old is late", { minutes: 61 }, MORE_HAPPENED_LINE],
	[
		"one second less than an hour old is fresh",
		{ minutes: 60, seconds: 59 },
		DEFECT_IN_XY,
	],
];

for (const [what, passAt, text] of AGES) {
	test(`an entry ${what}`, async (context) => {
		const scene = await SenderScene.start(context);
		await scene.turnOn("XY");
		scene.portal.atMinute(1);
		await fileDefectInXY(scene.portal);
		scene.portal.atTimeAfterNoon(passAt);

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), [text]);
	});
}

test("more than 50 entries since the last pass: the first line says more happened", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.pass();
	scene.portal.atMinute(2);
	await leads(scene.portal, 51);

	await scene.pass();

	const [message] = scene.messages();
	const lines = message.text.split("\n");
	assert.equal(lines[0], MORE_HAPPENED_LINE);
	assert.deepEqual(lines.slice(1, 3), [tookLead(3), tookLead(4)]);
	assert.equal(lines.at(-1), tookLead(52));
	assert.equal(message.disable_notification, undefined);
});

test("50 entries since the last pass, all of kinds not sent, the oldest after it: the line says more happened", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.turnOn();
	scene.portal.atMinute(1);
	await scene.pass();
	scene.portal.atMinute(2);
	for (let note = 0; note < 50; note++) {
		await scene.portal.post("/projects/AP/items/AP-1/note", {
			text: "A note.",
		});
	}

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [MORE_HAPPENED_LINE]);
});

// Fourteen sessions each claim a task of their own at minute 1: thirteen
// lines are cut to 300 characters, and the last line has the length given.
async function fourteenClaims(
	scene: SenderScene,
	lastLineLength: number,
): Promise<readonly string[]> {
	await leads(scene.portal, 13);
	const lines: string[] = [];
	for (let session = 1; session <= 14; session++) {
		const before = `AP · session ${session} claimed AP-${session} (`;
		const title =
			session < 14
				? "t".repeat(400)
				: "t".repeat(lastLineLength - before.length - 1);
		await scene.portal.post("/projects/AP/items", task(title));
		lines.push(
			session < 14
				? `${before}${"t".repeat(299 - before.length)}…`
				: `${before}${title})`,
		);
	}
	await scene.turnOn();
	scene.portal.atMinute(1);
	for (let session = 1; session <= 14; session++) {
		await scene.portal.post(`/projects/AP/items/AP-${session}/claim`, {
			session,
		});
	}
	return lines;
}

test("a text of exactly 4,000 characters is sent whole", async (context) => {
	const scene = await SenderScene.start(context);
	const lines = await fourteenClaims(scene, 87);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [lines.join("\n")]);
	assert.equal(Array.from(scene.sentTexts()[0] ?? "").length, 4000);
});

test("an entry that would take the text past 4,000 characters is sent by the next pass, none twice and none lost", async (context) => {
	const scene = await SenderScene.start(context);
	const lines = await fourteenClaims(scene, 88);

	await scene.pass();
	scene.portal.atMinute(2);
	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		lines.slice(0, 13).join("\n"),
		lines.slice(13).join("\n"),
	]);
});

// Eight sessions each claim a task whose title is 400 emoji, at minute 1.
// Each line is cut to 300 characters as the page counts them, which are 570
// UTF-16 units: the eight lines fit in 4,000 code points, and seven in 4,000
// UTF-16 units.
async function eightClaimsOfEmoji(
	scene: SenderScene,
): Promise<readonly string[]> {
	await leads(scene.portal, 7);
	const lines: string[] = [];
	for (let session = 1; session <= 8; session++) {
		const before = `AP · session ${session} claimed AP-${session} (`;
		await scene.portal.post("/projects/AP/items", task("😀".repeat(400)));
		lines.push(`${before}${"😀".repeat(299 - before.length)}…`);
	}
	await scene.turnOn();
	scene.portal.atMinute(1);
	for (let session = 1; session <= 8; session++) {
		await scene.portal.post(`/projects/AP/items/AP-${session}/claim`, {
			session,
		});
	}
	return lines;
}

test("a text of emoji is counted in UTF-16 units: what fits by code points but not by units is sent by the next pass", async (context) => {
	const scene = await SenderScene.start(context);
	const lines = await eightClaimsOfEmoji(scene);
	assert.ok(Array.from(lines.join("\n")).length <= 4000);

	await scene.pass();
	scene.portal.atMinute(2);
	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		lines.slice(0, 7).join("\n"),
		lines.slice(7).join("\n"),
	]);
	assert.ok((scene.sentTexts()[0] ?? "").length <= 4000);
});

// XY has no session, so that none is found dead in the hour. Each of the
// fourteen lines is cut to 300 characters, so the fourteenth is left out.
async function fourteenLongDefectsInXY(
	scene: SenderScene,
): Promise<readonly string[]> {
	await scene.turnOn("XY");
	scene.portal.atMinute(1);
	const lines: string[] = [];
	for (let item = 1; item <= 14; item++) {
		await scene.portal.post("/projects/XY/items", {
			kind: "defect",
			title: "d".repeat(400),
			description: "",
		});
		const before = `XY · an API caller filed the defect XY-${item} (`;
		lines.push(`${before}${"d".repeat(299 - before.length)}…`);
	}
	return lines;
}

test("an entry left out for the 4,000 characters that is an hour old at the next pass is never sent, and the line says more happened", async (context) => {
	const scene = await SenderScene.start(context);
	const lines = await fourteenLongDefectsInXY(scene);
	await scene.pass();
	scene.portal.atMinute(62);

	await scene.pass();
	scene.portal.atMinute(63);
	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		lines.slice(0, 13).join("\n"),
		MORE_HAPPENED_LINE,
	]);
});

test("two projects on: each its own message, with its own key, in the order the projects were created", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn("XY");
	await scene.turnOn("AP");
	scene.portal.atMinute(1);
	await lead(scene.portal, "XY");
	await lead(scene.portal, "AP");

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(2), tookLead(1, "XY")]);
});

test("of two projects, one off: only the other is sent", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn("XY");
	scene.portal.atMinute(1);
	await lead(scene.portal, "XY");
	await lead(scene.portal, "AP");

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(1, "XY")]);
});

test("a project created after the sender started, and turned on, is taken by the next pass", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.pass();
	await scene.portal.post("/projects", { key: "NW", name: "A new project" });
	await scene.turnOn("NW");
	scene.portal.atMinute(1);
	await lead(scene.portal, "NW");

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(1, "NW")]);
});

test("a fault in the pass of the first project is logged, and the second is still sent", async (context) => {
	const scene = await SenderScene.start(context);
	const api = scene.portal.restApi();
	scene.makeSenderAnew({
		request: (path) =>
			path === "/projects/AP/activity"
				? Promise.reject(new Error("The activity could not be read"))
				: api.request(path),
	});
	await scene.turnOn("AP");
	await scene.turnOn("XY");
	scene.portal.atMinute(1);
	await lead(scene.portal, "XY");
	scene.portal.forgetLoggedLines();

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [tookLead(1, "XY")]);
	assert.deepEqual(scene.loggedLines(), [
		"The pass for Telegram failed for AP: The activity could not be read",
	]);
});

test("what happened before the switch was turned off, and was not sent, is not sent when it is on again", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await lead(scene.portal);
	scene.portal.atMinute(2);
	await scene.turnOff();
	await scene.pass();
	scene.portal.atMinute(3);
	await scene.turnOn();

	await scene.pass();

	assert.deepEqual(scene.messages(), []);
});
