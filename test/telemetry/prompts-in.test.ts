import assert from "node:assert/strict";
import { test } from "node:test";
import type { Report } from "../../src/record/reports.ts";
import { LogsBatch } from "../../src/telemetry/logs-batch.ts";
import { reportsIn } from "../../src/telemetry/reports-in.ts";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	toolResult,
	userPrompt,
} from "./batches.ts";

const madeAt = Temporal.Instant.from("2026-12-09T12:03:00Z");

function reportsOf(body: object): Report[] {
	return reportsIn(LogsBatch.parse(body));
}

// Whose the prompt of the text given is read as, or none when it is dropped.
function fromOf(prompt?: string): string[] {
	return reportsOf(batchOf(userPrompt(madeAt, prompt))).map((report) =>
		report.kind === "prompt" ? report.from : report.kind,
	);
}

test("a prompt is taken with its session, when it was made and whose it is, and nothing more", () => {
	const [report] = reportsOf(batchOf(userPrompt(madeAt, "Go on.")));

	assert.deepEqual(
		{ ...report, madeAt: report?.madeAt.toString() },
		{
			kind: "prompt",
			claudeCodeSessionId: FIXTURE_SESSION_ID,
			madeAt: madeAt.toString(),
			from: "human",
		},
	);
});

test("a prompt of exactly <REDACTED> is not known", () => {
	assert.deepEqual(fromOf("<REDACTED>"), ["unknown"]);
});

test("a prompt of <REDACTED> with a line break after it is the human's", () => {
	assert.deepEqual(fromOf("<REDACTED>\n"), ["human"]);
});

test("a prompt of <REDACTED> with a space before it is the human's", () => {
	assert.deepEqual(fromOf(" <REDACTED>"), ["human"]);
});

test("a prompt that begins with a task notification is the session's own and is dropped", () => {
	assert.deepEqual(
		fromOf("<task-notification>\n<task-id>b1</task-id>\n</task-notification>"),
		[],
	);
});

test("a prompt that begins with a message of an agent is the session's own and is dropped", () => {
	assert.deepEqual(
		fromOf('<agent-message from="a1">Done.</agent-message>'),
		[],
	);
});

test("a prompt that begins with the agent message's opening without its space is the human's", () => {
	assert.deepEqual(fromOf("<agent-message>"), ["human"]);
});

test("a prompt with a space before a task notification is the human's, as nothing is trimmed", () => {
	assert.deepEqual(fromOf(" <task-notification>"), ["human"]);
});

test("a prompt that names a task notification after its start is the human's", () => {
	assert.deepEqual(fromOf("What is a <task-notification>?"), ["human"]);
});

test("a prompt the human typed is the human's", () => {
	assert.deepEqual(fromOf("Go on with the next work item."), ["human"]);
});

test("an empty prompt is the human's", () => {
	assert.deepEqual(fromOf(""), ["human"]);
});

test("a prompt of whitespace alone is the human's", () => {
	assert.deepEqual(fromOf(" \t "), ["human"]);
});

test("a prompt that ends in a line break is the human's", () => {
	assert.deepEqual(fromOf("Go on.\n"), ["human"]);
});

test("a prompt's report with no prompt is dropped", () => {
	assert.deepEqual(fromOf(), []);
});

test("a session's own prompt is dropped and the rest of its batch taken, in its order", () => {
	const reports = reportsOf(
		batchOf(
			userPrompt(madeAt, "Go on."),
			userPrompt(madeAt, "<task-notification>"),
			toolResult(),
			userPrompt(madeAt, "<REDACTED>"),
		),
	);

	assert.deepEqual(
		reports.map((report) => report.kind),
		["prompt", "tool-run", "prompt"],
	);
});
