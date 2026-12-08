import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

// What the activity answers of the questions that wait: the list, and the
// question on a started work item whose session waits.

const TEXT = "1. Which first?\nA. The page\nB. The tool";

async function ask(portal: Portal, session: number): Promise<void> {
	await portal.post("/projects/AP/questions", {
		session,
		text: TEXT,
		options: ["A", "B"],
	});
}

async function claim(portal: Portal, item: string, session: number) {
	await portal.post(`/projects/AP/items/${item}/claim`, { session });
}

async function activityOf(portal: Portal) {
	return (await portal.get("/projects/AP/activity")).body;
}

async function questionsListed(portal: Portal) {
	return (await portal.get("/projects/AP/questions")).body.questions;
}

function numbersOf(questions: readonly { number: number }[]): number[] {
	return questions.map(({ number }) => number);
}

test("a project with no question has no question that waits", async () => {
	const portal = await portalWithTwoSessions();

	const { questions } = await activityOf(portal);

	assert.deepEqual(questions, []);
});

test("a question that waits is answered as the questions list it, with the title of its work item", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(2);
	await ask(portal, 1);

	const { questions } = await activityOf(portal);

	const [listed] = await questionsListed(portal);
	assert.deepEqual(questions, [{ ...listed, itemTitle: "The first task" }]);
	assert.equal(listed.item, "AP-1");
	assert.equal(listed.askedAt, "2026-12-04T12:02:00Z");
});

test("a question of a session that held nothing has no work item and no title", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 2);

	const [question] = (await activityOf(portal)).questions;

	assert.equal(question.session, 2);
	assert.equal("item" in question, false);
	assert.equal("itemTitle" in question, false);
});

test("the title of a question's work item is the one it has now", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await ask(portal, 1);
	await portal.post("/projects/AP/items/AP-1/edit", {
		session: 1,
		title: "The renamed task",
	});

	const [question] = (await activityOf(portal)).questions;

	assert.equal(question.itemTitle, "The renamed task");
});

test("a question whose work item was released and archived since keeps its work item's title", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await ask(portal, 1);
	await portal.post("/projects/AP/items/AP-1/release", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/archive", {});

	const [question] = (await activityOf(portal)).questions;

	assert.equal(question.item, "AP-1");
	assert.equal(question.itemTitle, "The first task");
});

test("the questions that wait are listed the one that waited longest first", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(1);
	await ask(portal, 2);
	portal.atMinute(4);
	await ask(portal, 1);

	const { questions } = await activityOf(portal);

	assert.deepEqual(numbersOf(questions), [1, 2]);
	assert.deepEqual(
		questions.map(({ session }: { session: number }) => session),
		[2, 1],
	);
});

test("two questions asked at one moment are listed by their numbers", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 2);
	await ask(portal, 1);

	const { questions } = await activityOf(portal);

	assert.deepEqual(numbersOf(questions), [1, 2]);
});

test("a question answered, on the page or at the terminal, or closed is not among those that wait", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 1);
	await ask(portal, 2);
	await portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "A",
	});
	await ask(portal, 2);
	await portal.post("/projects/AP/questions/3/answer", {
		session: 2,
		answer: "B",
	});
	await ask(portal, 1);

	const { questions } = await activityOf(portal);

	assert.deepEqual(numbersOf(questions), [4]);
});

// The started work items

test("a started work item whose session waits has the question's number and when it was asked", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(3);
	await ask(portal, 1);

	const [started] = (await activityOf(portal)).work.started;

	assert.deepEqual(started.question, {
		number: 1,
		askedAt: "2026-12-04T12:03:00Z",
	});
});

test("a started work item whose session does not wait has no question", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await claim(portal, "AP-2", 2);
	await ask(portal, 2);

	const [first, second] = (await activityOf(portal)).work.started;

	assert.equal(first.id, "AP-1");
	assert.equal("question" in first, false);
	assert.equal(second.question.number, 1);
});

test("a started work item has no question once its session's question is answered", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await ask(portal, 1);
	await portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "A",
	});

	const [started] = (await activityOf(portal)).work.started;

	assert.equal("question" in started, false);
});
