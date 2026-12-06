import assert from "node:assert/strict";
import { test } from "node:test";
import {
	finishNewTasks,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;
const RUN_IT = "Run /retrospective before your next work item.";

// The portal of portalWithTwoSessions, with the lines that tell of a
// retrospective.
function portalWithLines(): Promise<Portal> {
	return portalWithTwoSessions({ retrospectiveLines: true });
}

// Has session 1 create and claim a work item of the kind, the next of AP.
async function claimNew(portal: Portal, kind: "task" | "defect") {
	await portal.post("/projects/AP/items", {
		...task("A work item"),
		kind,
		session: 1,
		claim: true,
	});
}

function finish(portal: Portal, cause?: string) {
	return new McpClient(portal).call("finish", { session: 1, cause });
}

async function briefingLines(portal: Portal): Promise<string[]> {
	const { text } = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});
	return text.split("\n");
}

// Started by session 1 as AP-3, and finished.
async function closeRetrospective(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
}

test("the finish that makes one due tells so, with the work items finished since the project began", async () => {
	const portal = await portalWithLines();
	await finishNewTasks(portal, 9);
	await claimNew(portal, "task");

	const answer = await finish(portal);

	assert.deepEqual(answer, {
		text: `AP-12 is done.\nA retrospective is due: 10 work items were finished since the project began. ${RUN_IT}`,
		isError: false,
	});
});

test("the finish of a defect with its cause tells that 1 defect got its cause", async () => {
	const portal = await portalWithLines();
	await claimNew(portal, "defect");

	const answer = await finish(portal, "AP-1");

	assert.equal(
		answer.text,
		`AP-3 is done; its cause is AP-1.\nA retrospective is due: 1 defect got its cause since the project began. ${RUN_IT}`,
	);
});

test("the finish of a second defect with its cause tells that 2 defects got their cause since the retrospective", async () => {
	const portal = await portalWithLines();
	await closeRetrospective(portal);
	await claimNew(portal, "defect");
	await finish(portal, "AP-1");
	await claimNew(portal, "defect");

	const answer = await finish(portal, "AP-1");

	assert.equal(
		answer.text,
		`AP-5 is done; its cause is AP-1.\nA retrospective is due: 2 defects got their cause since retrospective 1. ${RUN_IT}`,
	);
});

test("when both signs hold, the line of finish names both", async () => {
	const portal = await portalWithLines();
	await closeRetrospective(portal);
	await finishNewTasks(portal, 9);
	await claimNew(portal, "defect");

	const answer = await finish(portal, "AP-1");

	assert.equal(
		answer.text,
		`AP-13 is done; its cause is AP-1.\nA retrospective is due: 10 work items were finished and 1 defect got its cause since retrospective 1. ${RUN_IT}`,
	);
});

test("a finish when none is due has no second line", async () => {
	const portal = await portalWithLines();
	await claimNew(portal, "task");

	const answer = await finish(portal);

	assert.equal(answer.text, "AP-3 is done.");
});

test("a dead session's line comes before the two lines of finish", async () => {
	const portal = await portalWithLines();
	await finishNewTasks(portal, 9, 2);
	await claimNew(portal, "task");
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await finish(portal);

	assert.equal(
		answer.text,
		[
			"This session was taken for dead and is live again. Before this call it got its claim on AP-12 back.",
			"AP-12 is done.",
			`A retrospective is due: 10 work items were finished since the project began. ${RUN_IT}`,
		].join("\n"),
	);
});

test("the briefing says one is due right after the last handoff of none", async () => {
	const portal = await portalWithLines();
	await finishNewTasks(portal, 10);

	const lines = await briefingLines(portal);

	assert.deepEqual(lines.slice(0, 3), [
		"Session 3.",
		"Last handoff: none",
		"Retrospective: due. 10 work items were finished since the project began.",
	]);
});

test("the briefing names the one under way and its holder right after a handoff", async () => {
	const portal = await portalWithLines();
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	await portal.post("/projects/AP/retrospectives", { session: 1 });

	const lines = await briefingLines(portal);

	const afterHandoff = lines.indexOf("  What was learned.") + 1;
	assert.equal(
		lines[afterHandoff],
		"Retrospective: retrospective 1 is under way, held by session 1.",
	);
});

test("the briefing names the one under way that no session holds, and says to go on with it", async () => {
	const portal = await portalWithLines();
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const lines = await briefingLines(portal);

	assert.equal(
		lines[2],
		"Retrospective: retrospective 1 is under way and not held. Run /retrospective to go on with it.",
	);
});

test("the briefing has no retrospective line when none is due or under way", async () => {
	const portal = await portalWithLines();
	await closeRetrospective(portal);

	const lines = await briefingLines(portal);

	assert.equal(
		lines.some((line) => line.startsWith("Retrospective")),
		false,
	);
});

test("without the option, neither the finish nor the briefing tells that one is due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 9);
	await claimNew(portal, "task");

	const answer = await finish(portal);
	const lines = await briefingLines(portal);

	assert.equal(answer.text, "AP-12 is done.");
	assert.equal(
		lines.some((line) => line.startsWith("Retrospective")),
		false,
	);
	const { body } = await portal.get("/projects/AP/briefing");
	assert.deepEqual(body.briefing.retrospective, { due: { finished: 10 } });
});
