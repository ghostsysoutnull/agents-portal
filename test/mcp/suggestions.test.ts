import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	finishNewTasks,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

// The rules are in docs/design/retrospective.md, "Suggestions, their states
// and their figure (AP-126)".

const SILENCE_LIMIT_MINUTES = 30;
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const TEXT = "The brief says what a missing field gets.";

const CAME_BACK =
	"This session was taken for dead and is live again. Before this call it got its claim on AP-3 back.";

function call(portal: Portal, args: object) {
	return new McpClient(portal).call("retrospective", { session: 1, ...args });
}

function suggest(portal: Portal, kind = 1) {
	return call(portal, { action: "suggest", text: TEXT, kind });
}

function putIntoEffect(portal: Portal) {
	return call(portal, {
		action: "state",
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
}

function judge(portal: Portal, state: "helped" | "withdrawn") {
	return call(portal, {
		action: "state",
		suggestion: 1,
		state,
		why: "The figure said so.",
	});
}

async function makeKind(portal: Portal, name: string): Promise<void> {
	await call(portal, { action: "kind", name, belongs: "What belongs here." });
}

// Session 1 holds retrospective 1, as AP-3, and AP has kind 1, a rule with a
// gap.
async function portalWithKind(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await call(portal, { action: "start" });
	await makeKind(portal, "a rule with a gap");
	return portal;
}

// Session 1 finishes retrospective 1, AP-3, and starts retrospective 2.
async function nextRetrospective(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await call(portal, { action: "start" });
}

// Session 2 creates, claims and finishes a task with so many faults.
async function doneTask(portal: Portal, faults: number): Promise<void> {
	const { body } = await portal.post("/projects/AP/items", {
		...task("A task"),
		session: 2,
		claim: true,
	});
	const item = body.item.id;
	for (let added = 0; added < faults; added++) {
		await portal.post(`/projects/AP/items/${item}/finding`, {
			foundBy: "reviewer",
			text: "A fault.",
			countsAgainst: "main",
		});
	}
	await portal.post(`/projects/AP/items/${item}/finish`, { session: 2 });
}

// Session 1 sorts every finding under no kind into kind 1.
async function sortAll(portal: Portal): Promise<void> {
	const { body } = await portal.get("/projects/AP/retrospectives");
	const findings = body.unsorted.findings.map(
		({ item, number }: { item: string; number: number }) => ({
			item,
			number,
			kind: 1,
		}),
	);
	await portal.post("/projects/AP/retrospectives/sort", {
		session: 1,
		findings,
	});
}

async function suggestionLine(portal: Portal): Promise<string | undefined> {
	const { text } = await call(portal, { action: "read" });
	return text.split("\n").find((line) => line.startsWith("- Suggestion 1,"));
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

// Making and setting

test("suggest answers its line, then the suggestions, word for word", async () => {
	const portal = await portalWithKind();

	const answer = await suggest(portal);

	assert.deepEqual(answer, {
		text: [
			"Suggestion 1 made, about kind 1, a rule with a gap.",
			"Suggestions:",
			`- Suggestion 1, by retrospective 1, kind 1, made: ${TEXT}`,
		].join("\n"),
		isError: false,
	});
});

test("suggest's line adds no full stop to a kind's name that ends with one", async () => {
	const portal = await portalWithKind();
	await makeKind(portal, "a test that cannot fail.");

	const answer = await suggest(portal, 2);

	assert.equal(
		answer.text.split("\n")[0],
		"Suggestion 1 made, about kind 2, a test that cannot fail.",
	);
});

test("state in-effect answers its line, then the suggestions, word for word", async () => {
	const portal = await portalWithKind();
	await suggest(portal);

	const answer = await putIntoEffect(portal);

	assert.deepEqual(answer, {
		text: [
			"Suggestion 1 is in effect now.",
			"Suggestions:",
			`- Suggestion 1, by retrospective 1, kind 1, in effect with commit ${COMMIT} (no work item before, none after yet): ${TEXT}`,
		].join("\n"),
		isError: false,
	});
});

test("state helped answers its line, and the suggestion's second line says why", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await nextRetrospective(portal);

	const answer = await judge(portal, "helped");

	assert.equal(
		answer.text,
		[
			"Suggestion 1 is helped now.",
			"Suggestions:",
			`- Suggestion 1, by retrospective 1, kind 1, helped with commit ${COMMIT} (no work item before, none after yet, when judged; none after yet, now): ${TEXT}`,
			"  Why: The figure said so.",
		].join("\n"),
	);
});

test("state withdrawn of one that was in effect names no commit and has its figure as judged", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await nextRetrospective(portal);

	const answer = await judge(portal, "withdrawn");

	assert.equal(
		answer.text,
		[
			"Suggestion 1 is withdrawn now.",
			"Suggestions:",
			`- Suggestion 1, by retrospective 1, kind 1, withdrawn (no work item before, none after yet, when judged): ${TEXT}`,
			"  Why: The figure said so.",
		].join("\n"),
	);
});

test("a suggestion withdrawn while made has no figure", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await judge(portal, "withdrawn");

	assert.equal(
		await suggestionLine(portal),
		`- Suggestion 1, by retrospective 1, kind 1, withdrawn: ${TEXT}`,
	);
});

test("a dead session's line comes before the answers of suggest and of state", async () => {
	const portal = await portalWithKind();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const made = await suggest(portal);
	portal.atMinute(2 * SILENCE_LIMIT_MINUTES);
	const set = await putIntoEffect(portal);

	assert.deepEqual(made.text.split("\n").slice(0, 2), [
		CAME_BACK,
		"Suggestion 1 made, about kind 1, a rule with a gap.",
	]);
	assert.deepEqual(set.text.split("\n").slice(0, 2), [
		CAME_BACK,
		"Suggestion 1 is in effect now.",
	]);
});

test("suggest with no text is answered with the address's refusal", async () => {
	const portal = await portalWithKind();

	const answer = await call(portal, { action: "suggest", kind: 1 });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The input does not fit at "text": /);
});

test("state with no suggestion is refused by the tool, and only measured", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	const before = await countOf(portal);

	const answer = await call(portal, {
		action: "state",
		state: "in-effect",
		commit: COMMIT,
	});

	assert.deepEqual(answer, {
		text: 'The action state needs "suggestion": the number of the suggestion to set.',
		isError: true,
	});
	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"tool-call-measured",
	]);
});

// The figure in words

test("the figure writes a whole rate with one figure after the point", async () => {
	const portal = await portalWithKind();
	await doneTask(portal, 2);
	await sortAll(portal);
	await suggest(portal);
	await putIntoEffect(portal);

	assert.match(
		(await suggestionLine(portal)) ?? "",
		/ \(2\.0 for each work item before, none after yet\): /,
	);
});

// 3 findings on 20 work items are 0.15, which toFixed alone writes 0.1. The
// part after, since the part before counts at most 10 work items.
test("the figure rounds a half up", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await doneTask(portal, 3);
	for (let count = 0; count < 19; count++) {
		await doneTask(portal, 0);
	}
	await sortAll(portal);

	assert.match(
		(await suggestionLine(portal)) ?? "",
		/ \(no work item before, 0\.2 after, on 20 work items\): /,
	);
});

test("the figure after names its work items and one finding not sorted yet", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await doneTask(portal, 1);
	await doneTask(portal, 0);

	assert.match(
		(await suggestionLine(portal)) ?? "",
		/ \(no work item before, 0\.0 after, on 2 work items, 1 finding not sorted yet\): /,
	);
});

test("the figure after names its one work item and the findings not sorted yet", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await doneTask(portal, 2);

	assert.match(
		(await suggestionLine(portal)) ?? "",
		/ \(no work item before, 0\.0 after, on 1 work item, 2 findings not sorted yet\): /,
	);
});

// The figure as judged in words: docs/design/retrospective.md, "The figure as
// judged, in the answers and the agents' text (AP-248)".

test("a helped suggestion has the figure as judged, then the part after of the figure now with its findings not sorted yet", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await doneTask(portal, 2);
	await sortAll(portal);
	await nextRetrospective(portal);
	await judge(portal, "helped");

	await doneTask(portal, 1);

	assert.match(
		(await suggestionLine(portal)) ?? "",
		/ \(no work item before, 2\.0 after, on 1 work item, when judged; 1\.0 after, on 2 work items, 1 finding not sorted yet, now\): /,
	);
});

test("a suggestion helped and then withdrawn is one line, with the figure of its newest judgement", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await doneTask(portal, 0);
	await nextRetrospective(portal);
	await judge(portal, "helped");
	await doneTask(portal, 0);

	const answer = await judge(portal, "withdrawn");

	assert.deepEqual(answer.text.split("\n").slice(1), [
		"Suggestions:",
		`- Suggestion 1, by retrospective 1, kind 1, withdrawn (no work item before, 0.0 after, on 2 work items, when judged): ${TEXT}`,
		"  Why: The figure said so.",
	]);
});

// The reading

test("the reading's text has the suggestions between the kinds and the work since the last retrospective", async () => {
	const portal = await portalWithKind();
	await suggest(portal);

	const answer = await call(portal, { action: "read" });

	assert.equal(
		answer.text,
		[
			"Retrospectives:",
			"- Retrospective 1, AP-3, by session 1: started, held by session 1.",
			"Kinds of fault:",
			"- Kind 1, a rule with a gap (0 faults caught, 0 findings rejected): What belongs here.",
			"Suggestions:",
			`- Suggestion 1, by retrospective 1, kind 1, made: ${TEXT}`,
			"Defects with a cause since the project began: none",
			"Work items finished since the project began: none",
			"Findings under no kind: none",
		].join("\n"),
	);
});

test("the reading's text says Suggestions: none when there is none", async () => {
	const portal = await portalWithKind();

	const answer = await call(portal, { action: "read" });

	assert.ok(answer.text.split("\n").includes("Suggestions: none"));
});

// The briefing

async function briefingLines(portal: Portal): Promise<string[]> {
	const { text } = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});
	return text.split("\n");
}

const WATCHED = [
	"Suggestions still watched:",
	`- Suggestion 1, a rule with a gap (no work item before, none after yet): ${TEXT}`,
];

test("the briefing lists the suggestions still watched after the line of the retrospective under way", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);

	const lines = await briefingLines(portal);

	assert.deepEqual(lines.slice(1, 5), [
		"Last handoff: none",
		"Retrospective: retrospective 1 is under way, held by session 1.",
		...WATCHED,
	]);
});

test("the briefing lists the suggestions still watched after the line that one is due", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await finishNewTasks(portal, 10, 2);

	const lines = await briefingLines(portal);

	assert.deepEqual(lines.slice(1, 5), [
		"Last handoff: none",
		"Retrospective: due. 10 work items were finished since retrospective 1.",
		"Suggestions still watched:",
		`- Suggestion 1, a rule with a gap (no work item before, 0.0 after, on 10 work items): ${TEXT}`,
	]);
});

test("the briefing lists the suggestions still watched alone, with none due", async () => {
	const portal = await portalWithKind();
	await suggest(portal);
	await putIntoEffect(portal);
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const lines = await briefingLines(portal);

	assert.deepEqual(lines.slice(1, 5), [
		"Last handoff: none",
		...WATCHED,
		"Dead sessions: none",
	]);
});

test("the briefing has no list when no suggestion is in effect", async () => {
	const portal = await portalWithKind();
	await suggest(portal);

	const lines = await briefingLines(portal);

	assert.equal(
		lines.some((line) => line.startsWith("Suggestions")),
		false,
	);
});

// The tool

test("an action that is not known is answered with the six actions", async () => {
	const portal = await portalWithKind();

	const answer = await call(portal, { action: "stop" });

	assert.deepEqual(answer, {
		text: 'No action "stop": the actions are start, read, kind, sort, suggest and state.',
		isError: true,
	});
});

test("the tool, its action and its six new fields are described word for word", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "retrospective",
	);
	const { properties } = tool.inputSchema;
	assert.equal(
		tool.description,
		"Start, take over or read a retrospective, make kinds of fault and sort findings into them, and make and judge suggestions.",
	);
	assert.deepEqual(
		[
			properties.action.description,
			properties.text.description,
			properties.kind.description,
			properties.suggestion.description,
			properties.state.description,
			properties.commit.description,
			properties.why.description,
		],
		[
			"start, read, kind, sort, suggest or state",
			"For suggest: what to change in how the agents work, in one sentence on one line.",
			"For suggest: the number of the kind of fault it should bring down.",
			"For state: the suggestion's number.",
			"For state: in-effect, helped or withdrawn.",
			"For state in-effect: the id of the commit that put it into effect, 40 characters.",
			"For state helped or withdrawn: why, in one line.",
		],
	);
});
