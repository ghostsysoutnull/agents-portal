import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	type Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

function call(portal: Portal, action: string, session: number) {
	return new McpClient(portal).call("retrospective", { session, action });
}

// Retrospective 1, done, as AP-3, and retrospective 2 as AP-4, started by
// session 1 and no longer held: session 1 claimed AP-1 since.
async function portalWithTwoRetrospectives(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await call(portal, "start", 1);
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await call(portal, "start", 1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

test("a first start answers that the retrospective started, then the reading", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "start", 1);

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text,
		[
			"Retrospective 1 started, as work item AP-3.",
			"Retrospectives:",
			"- Retrospective 1, AP-3, by session 1: started, held by session 1.",
			"Kinds of fault: none",
			"Suggestions: none",
			"Defects with a cause since the project began: none",
			"Work items finished since the project began: none",
			"Findings under no kind: none",
		].join("\n"),
	);
});

test("a start of one no session holds answers that it is taken over, then the reading, word for word", async () => {
	const portal = await portalWithTwoRetrospectives();

	const answer = await call(portal, "start", 2);

	assert.equal(
		answer.text,
		[
			"Retrospective 2 taken over, as work item AP-4.",
			"Retrospectives:",
			"- Retrospective 1, AP-3, by session 1: done.",
			"- Retrospective 2, AP-4, by session 1: started, held by session 2.",
			"Kinds of fault: none",
			"Suggestions: none",
			"Defects with a cause since retrospective 1: none",
			"Work items finished since retrospective 1: none",
			"Findings under no kind: none",
		].join("\n"),
	);
});

test("a start by the session that holds it answers that it holds it already", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "start", 1);

	const answer = await call(portal, "start", 1);

	assert.match(
		answer.text,
		/^This session holds retrospective 1 already, as work item AP-3\.\nRetrospectives:\n/,
	);
});

test("a dead session that held it is told it came back, before that it holds it already", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "start", 1);
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await call(portal, "start", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await call(portal, "start", 1);

	assert.equal(
		answer.text.split("\n").slice(0, 2).join("\n"),
		[
			"This session was taken for dead and is live again. Before this call it got its claim on AP-4 back.",
			"This session holds retrospective 2 already, as work item AP-4.",
		].join("\n"),
	);
});

test("a start of one another session holds is refused with the line of a refused claim", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "start", 1);

	const answer = await call(portal, "start", 2);

	assert.equal(answer.isError, true);
	assert.equal(
		answer.text,
		"Work item AP-3 is held by session 1: claim another work item, or ask that session to finish or hand off.",
	);
});

test("a read with no retrospective, no kind and no finding says none of each", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "read", 1);

	assert.equal(
		answer.text,
		[
			"Retrospectives: none",
			"Kinds of fault: none",
			"Suggestions: none",
			"Defects with a cause since the project began: none",
			"Work items finished since the project began: none",
			"Findings under no kind: none",
		].join("\n"),
	);
});

test("a read lists the retrospectives by number, each with its status", async () => {
	const portal = await portalWithTwoRetrospectives();

	const answer = await call(portal, "read", 2);

	assert.equal(
		answer.text,
		[
			"Retrospectives:",
			"- Retrospective 1, AP-3, by session 1: done.",
			"- Retrospective 2, AP-4, by session 1: started, not held.",
			"Kinds of fault: none",
			"Suggestions: none",
			"Defects with a cause since retrospective 1: none",
			"Work items finished since retrospective 1: none",
			"Findings under no kind: none",
		].join("\n"),
	);
});

test("an action that is not known is refused with the list of actions, and only measured", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	const answer = await call(portal, "stop", 1);

	assert.equal(answer.isError, true);
	assert.equal(
		answer.text,
		'No action "stop": the actions are start, read, kind, sort, suggest and state.',
	);
	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"tool-call-measured",
	]);
});

test("the tool and its action field are described word for word", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "retrospective",
	);
	assert.equal(
		tool.description,
		"Start, take over or read a retrospective, make kinds of fault and sort findings into them, and make and judge suggestions.",
	);
	assert.equal(
		tool.inputSchema.properties.action.description,
		"start, read, kind, sort, suggest or state",
	);
});
