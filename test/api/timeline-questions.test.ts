import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

const TIMELINE = "/projects/AP/timeline";

async function ask(portal: Portal, session: number, text: string) {
	await portal.post("/projects/AP/questions", {
		session,
		text,
		options: ["A"],
	});
}

test("a lane has the questions of its session, as the questions address gives them", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(1);
	await ask(portal, 1, "Shall I go on?");
	portal.atMinute(2);

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(body.sessions[0].questions, [
		{
			number: 1,
			text: "Shall I go on?",
			askedAt: "2026-12-04T12:01:00Z",
			state: "open",
		},
	]);
});

test("a question has neither its session nor its options on the timeline", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 1, "Shall I go on?");

	const { body } = await portal.get(TIMELINE);
	const [question] = body.sessions[0].questions;

	assert.equal("session" in question, false);
	assert.equal("options" in question, false);
});

test("a session with no question has an empty list", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 1, "Shall I go on?");

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(body.sessions[1].questions, []);
});

test("an answered question has its answer, where and when, as text", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 1, "Shall I go on?");
	portal.atMinute(1);
	await portal.post("/projects/AP/questions/1/answer", {
		session: 1,
		answer: "Yes",
	});

	const { body } = await portal.get(TIMELINE);
	const [question] = body.sessions[0].questions;

	assert.deepEqual(
		[question.state, question.answer, question.where, question.answeredAt],
		["answered", "Yes", "terminal", "2026-12-04T12:01:00Z"],
	);
});

test("a question closed by asking again has when and why, the time as text", async () => {
	const portal = await portalWithTwoSessions();
	await ask(portal, 1, "The first question");
	portal.atMinute(1);
	await ask(portal, 1, "The second question");

	const { body } = await portal.get(TIMELINE);
	const [closed] = body.sessions[0].questions;

	assert.deepEqual(
		[closed.state, closed.closedBecause, closed.closedAt],
		["closed", "asked-again", "2026-12-04T12:01:00Z"],
	);
});
