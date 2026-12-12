import assert from "node:assert/strict";
import { test } from "node:test";
import { portalWithTwoProjects } from "./all-projects-portal.ts";
import { eventKinds, handoffSections, Portal, task } from "./portal.ts";

// The questions that wait in every project, as the activity of all projects
// answers them. AP's session 1 holds AP-1; XY's session 1 holds nothing.

const ACTIVITY = "/activity";

async function ask(portal: Portal, project: string, text = "Which first?") {
	await portal.post(`/projects/${project}/questions`, {
		session: 1,
		text,
		options: ["A", "B"],
	});
}

async function questionsOf(portal: Portal) {
	return (await portal.get(ACTIVITY)).body.questions;
}

// Each question by its project and its number.
function placesOf(questions: { project: string; number: number }[]) {
	return questions.map(({ project, number }) => `${project} ${number}`);
}

test("questions is a key of the answer after projects", async () => {
	const portal = await portalWithTwoProjects();

	const { body } = await portal.get(ACTIVITY);

	const keys = Object.keys(body);
	assert.equal(keys.indexOf("questions"), keys.indexOf("projects") + 1);
});

test("with no question that waits, questions is an empty list", async () => {
	const portal = await portalWithTwoProjects();

	assert.deepEqual(await questionsOf(portal), []);
});

test("with no project, questions is an empty list", async () => {
	assert.deepEqual(await questionsOf(new Portal()), []);
});

test("a question is its project's activity entry, key for key, with the project as its first key", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "all projects",
	});
	await ask(portal, "AP");

	const [question] = await questionsOf(portal);

	const [ofProject] = (await portal.get("/projects/AP/activity")).body
		.questions;
	assert.deepEqual(question, { project: "AP", ...ofProject });
	assert.deepEqual(Object.keys(question), [
		"project",
		...Object.keys(ofProject),
	]);
	assert.equal(question.state, "open");
	assert.equal(question.sessionName, "all projects");
	assert.equal(question.itemTitle, "A task of AP");
});

test("the same number waits in two projects: each question is there, with its own project", async () => {
	const portal = await portalWithTwoProjects();
	await ask(portal, "AP", "Of AP?");
	await ask(portal, "XY", "Of XY?");

	const questions = await questionsOf(portal);

	assert.deepEqual(
		questions.map(({ project, number, text }: Record<string, unknown>) => ({
			project,
			number,
			text,
		})),
		[
			{ project: "AP", number: 1, text: "Of AP?" },
			{ project: "XY", number: 1, text: "Of XY?" },
		],
	);
});

test("of two questions of two projects the older comes first, whichever project it is of", async () => {
	const portal = await portalWithTwoProjects();
	portal.atTimeAfterNoon({ hours: 28, minutes: 11 });
	await ask(portal, "XY");
	portal.atTimeAfterNoon({ hours: 28, minutes: 12 });
	await ask(portal, "AP");

	assert.deepEqual(placesOf(await questionsOf(portal)), ["XY 1", "AP 1"]);
});

test("of questions asked at one instant, the project created first comes first, and inside a project the lower number", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await portal.post("/projects/XY/questions", { session: 2, text: "Then?" });
	await ask(portal, "XY");
	await ask(portal, "AP");

	assert.deepEqual(placesOf(await questionsOf(portal)), [
		"AP 1",
		"XY 1",
		"XY 2",
	]);
});

test("a question is of the work item its session held when it asked, not the one it holds now", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/AP/items", task("The next task of AP"));
	await ask(portal, "AP");
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const [question] = await questionsOf(portal);

	assert.deepEqual(
		[question.item, question.itemTitle],
		["AP-1", "A task of AP"],
	);
});

test("a question of a session that held nothing has no work item and no title", async () => {
	const portal = await portalWithTwoProjects();
	await ask(portal, "XY");

	const [question] = await questionsOf(portal);

	assert.equal("item" in question, false);
	assert.equal("itemTitle" in question, false);
});

test("a question answered no longer waits", async () => {
	const portal = await portalWithTwoProjects();
	await ask(portal, "AP");
	await portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "A",
	});

	assert.deepEqual(await questionsOf(portal), []);
});

test("a question of a session that handed off no longer waits", async () => {
	const portal = await portalWithTwoProjects();
	await ask(portal, "XY");
	await portal.post("/projects/XY/sessions/1/handoff", handoffSections());

	assert.deepEqual(await questionsOf(portal), []);
});

test("reading the questions adds no event", async () => {
	const portal = await portalWithTwoProjects();
	await ask(portal, "AP");
	const before = await eventKinds(portal, "AP");

	await portal.get(ACTIVITY);

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});
