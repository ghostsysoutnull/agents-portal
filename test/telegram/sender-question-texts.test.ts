import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { handoffSections, task } from "../api/portal.ts";
import {
	ASKS_ON_TASK,
	QUESTION,
	sceneWithTask,
	textOf,
} from "./question-scenes.ts";
import type { SenderScene } from "./sender-scene.ts";

// How a question's text and its work item's title are cut, counted in UTF-16
// units, and which title a message has.

const REST_AT_TERMINAL = "…\nThe rest of the question is at the terminal.";

const GRINNING_FACE = "😀";

async function sentTextOfQuestion(
	context: TestContext,
	text: string,
): Promise<string> {
	const scene = await sceneWithTask(context);
	await scene.ask({ text });
	await scene.pass();
	return scene.sentTexts()[0] ?? "";
}

// AP on with AP-3 of the title given, held by session 1, which asks.
async function sceneAskingOnTitle(
	context: TestContext,
	title: string,
): Promise<SenderScene> {
	const scene = await sceneWithTask(context);
	await scene.portal.post("/projects/AP/items", task(title));
	await scene.portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await scene.ask({ text: QUESTION });
	return scene;
}

function firstLineOf(text: string): string {
	return text.split("\n")[0] ?? "";
}

test("a question's text of 3,500 characters is not cut", async (context) => {
	const text = "x".repeat(3500);

	assert.equal(
		await sentTextOfQuestion(context, text),
		textOf(ASKS_ON_TASK, text),
	);
});

test("a question's text of 3,501 characters is cut to 3,500, and its last line says the terminal has the rest", async (context) => {
	const text = `${"x".repeat(3500)}y`;

	assert.equal(
		await sentTextOfQuestion(context, text),
		textOf(ASKS_ON_TASK, `${"x".repeat(3500)}${REST_AT_TERMINAL}`),
	);
});

test("a cut that would split a pair keeps 3,499 characters", async (context) => {
	const text = `${"x".repeat(3499)}${GRINNING_FACE}y`;

	assert.equal(
		await sentTextOfQuestion(context, text),
		textOf(ASKS_ON_TASK, `${"x".repeat(3499)}${REST_AT_TERMINAL}`),
	);
});

test("a pair that ends at the 3,500th character is kept whole", async (context) => {
	const text = `${"x".repeat(3498)}${GRINNING_FACE}y`;

	assert.equal(
		await sentTextOfQuestion(context, text),
		textOf(
			ASKS_ON_TASK,
			`${"x".repeat(3498)}${GRINNING_FACE}${REST_AT_TERMINAL}`,
		),
	);
});

test("a cut text that is then changed keeps its cut, and gains its last line", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: "x".repeat(3501) });
	await scene.pass();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.equal(
		scene.edits()[0].text,
		`${textOf(ASKS_ON_TASK, `${"x".repeat(3500)}${REST_AT_TERMINAL}`)}\n\nAnswered at the terminal.`,
	);
});

test("a title of 101 characters is cut to 100 and '…'", async (context) => {
	const scene = await sceneAskingOnTitle(context, "t".repeat(101));

	await scene.pass();

	assert.equal(
		firstLineOf(scene.sentTexts()[0] ?? ""),
		`AP · session 1 asks, on AP-3 (${"t".repeat(100)}…)`,
	);
});

test("a title of 100 characters is not cut", async (context) => {
	const scene = await sceneAskingOnTitle(context, "t".repeat(100));

	await scene.pass();

	assert.equal(
		firstLineOf(scene.sentTexts()[0] ?? ""),
		`AP · session 1 asks, on AP-3 (${"t".repeat(100)})`,
	);
});

test("a change has the title as it is now, after the work item was edited", async (context) => {
	const scene = await sceneAskingOnTitle(context, "The old title");
	await scene.pass();
	await scene.portal.post("/projects/AP/items/AP-3/edit", {
		title: "The new title",
	});
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.equal(
		firstLineOf(scene.edits()[0].text),
		"AP · session 1 asks, on AP-3 (The new title)",
	);
});

test("an archived work item's title is read as any other", async (context) => {
	const scene = await sceneAskingOnTitle(context, "A title");
	await scene.pass();
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const archived = await scene.portal.post(
		"/projects/AP/items/AP-3/archive",
		{},
	);

	await scene.pass();

	assert.equal(archived.status, 200);
	assert.equal(
		firstLineOf(scene.edits()[0].text),
		"AP · session 1 asks, on AP-3 (A title)",
	);
});

test("a question's first line writes the name of its session after its number", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "telegram formatting",
	});
	await scene.ask({ text: "Which?" });

	await scene.pass();

	assert.equal(
		firstLineOf(scene.sentTexts()[0] ?? ""),
		'AP · session 1 "telegram formatting" asks, on AP-1 (The first task)',
	);
});
