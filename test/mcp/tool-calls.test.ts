import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
	eventKinds,
	Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

type Sizes = { readonly inputBytes: number; readonly resultBytes: number };

async function overheadOf(portal: Portal, session: number) {
	const { body } = await portal.get(`/projects/AP/sessions/${session}`);
	return body.overhead;
}

// AP-1 held by session 1 since noon, and session 1 silent since.
async function portalWithSession1Dead(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	return portal;
}

function sizesOf(args: object, answer: string): Sizes {
	return {
		inputBytes: Buffer.byteLength(JSON.stringify(args), "utf8"),
		resultBytes: Buffer.byteLength(answer, "utf8"),
	};
}

test("a tool call is measured for its session: its arguments and its answer", async () => {
	const portal = await portalWithTwoSessions();
	const args = { session: 1, item: "AP-1" };

	const answer = await new McpClient(portal).call("claim", args);

	const { calls, inputBytes, resultBytes } = await overheadOf(portal, 1);
	assert.deepEqual(
		{ calls, inputBytes, resultBytes },
		{ calls: 1, ...sizesOf(args, answer.text) },
	);
});

test("the sizes are counted in bytes of UTF-8", async () => {
	const portal = await portalWithTwoSessions();
	const args = { session: 1, title: "Café", description: "" };

	const answer = await new McpClient(portal).call("defect", args);

	const { inputBytes, resultBytes } = await overheadOf(portal, 1);
	assert.deepEqual({ inputBytes, resultBytes }, sizesOf(args, answer.text));
	assert.equal(inputBytes, JSON.stringify(args).length + 1);
});

test("a refused tool call is measured with the refusal's text", async () => {
	const portal = await portalWithTwoSessions();
	const args = { session: 1 };

	const answer = await new McpClient(portal).call("finish", args);

	assert.equal(answer.isError, true);
	const { calls, resultBytes } = await overheadOf(portal, 1);
	assert.deepEqual(
		{ calls, resultBytes },
		{ calls: 1, resultBytes: sizesOf(args, answer.text).resultBytes },
	);
});

test("the answer of a session that came back is measured with the came-back line", async () => {
	const portal = await portalWithSession1Dead();
	const args = { session: 1, item: "AP-2" };

	const answer = await new McpClient(portal).call("look_up", args);

	assert.match(answer.text, /^This session was taken for dead/);
	const { resultBytes } = await overheadOf(portal, 1);
	assert.equal(resultBytes, sizesOf(args, answer.text).resultBytes);
});

test("a lead is measured for the session it opened", async () => {
	const portal = await portalWithTwoSessions();
	const args = { agent: "Claude Code" };

	const answer = await new McpClient(portal).call("lead", args);

	const { calls, inputBytes, resultBytes } = await overheadOf(portal, 3);
	assert.deepEqual(
		{ calls, inputBytes, resultBytes },
		{ calls: 1, ...sizesOf(args, answer.text) },
	);
});

test("a lead that opened no session is answered as it was", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal, "APP").call("lead", {
		agent: "Claude Code",
	});

	assert.deepEqual(answer, {
		text: "There is no project with the key APP: create it first.\nProjects that exist: AP, XY.",
		isError: true,
	});
});

test("a call of a session that does not exist is not measured, and its answer is not changed", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("look_up", {
		session: 3,
		item: "AP-1",
	});

	assert.deepEqual(answer, {
		text: "There is no session 3 in project AP: list the project's sessions.",
		isError: true,
	});
	assert.equal(
		(await eventKinds(portal, "AP")).includes("tool-call-measured"),
		false,
	);
});

test("a handoff call is measured after the handoff, and the session stays ended", async () => {
	const portal = await portalWithTwoSessions();

	await new McpClient(portal).call("handoff", {
		session: 1,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
	});

	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"handoff-recorded",
		"tool-call-measured",
	]);
	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "ended");
});

test("a measured tool call is still logged in one line", async () => {
	const portal = await portalWithTwoSessions();
	portal.forgetLoggedLines();

	await new McpClient(portal).call("claim", { session: 1, item: "AP-1" });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 tool AP claim, session 1: done, 0 ms",
	]);
});

test("a dead session whose call is refused before its sign of life is measured and stays dead", async () => {
	const portal = await portalWithSession1Dead();
	const client = new McpClient(portal);

	const refused = await client.call("claim", {
		session: 1,
		kind: "task",
		title: "A task with no description",
	});

	assert.equal(refused.isError, true);
	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.overhead.calls, 1);
	assert.equal(body.session.state, "dead");
});

test("a dead session whose refused call was measured is told at its next call that it came back with its claim", async () => {
	const portal = await portalWithSession1Dead();
	const client = new McpClient(portal);
	await client.call("claim", { session: 1, kind: "task", title: "A task" });

	const answer = await client.call("look_up", { session: 1, item: "AP-1" });

	assert.match(
		answer.text,
		/^This session was taken for dead and is live again\. Before this call it got its claim on AP-1 back\.\n/,
	);
});

test("a measure that fails leaves the answer as it is, and logs a line of its own after the call's", async () => {
	const database = new DatabaseSync(":memory:");
	const portal = new Portal(database);
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The task"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	database.exec(`
		CREATE TRIGGER no_measure BEFORE INSERT ON event
		WHEN NEW.kind = 'tool-call-measured'
		BEGIN SELECT RAISE(ABORT, 'the measure is refused'); END;
	`);
	portal.forgetLoggedLines();

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(answer, {
		text: "Session 1 holds no work item: claim one first.",
		isError: true,
	});
	const [callLine, faultLine, ...more] = portal.loggedLines();
	assert.match(
		callLine ?? "",
		/^12:00:00 tool AP finish, session 1: refused, /,
	);
	assert.match(
		faultLine ?? "",
		/^12:00:00 tool AP finish, session 1: not measured: Error: the measure is refused\n\s+at /,
	);
	assert.deepEqual(more, []);
});
