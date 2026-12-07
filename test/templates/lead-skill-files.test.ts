import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import { RetrospectiveTool } from "../../src/mcp/retrospective-tool.ts";
import type { ToolAnswers } from "../../src/mcp/tool-answers.ts";

const TOP = resolve(import.meta.dirname, "../..");

const PERMISSION = "Bash(python3 .claude/skills/lead/wait-for-answer.py *)";
const WAITING_COMMAND = "python3 .claude/skills/lead/wait-for-answer.py N";

function read(path: string): string {
	return readFileSync(resolve(TOP, path), "utf8");
}

const COPIES: ReadonlyArray<readonly [string, string]> = [
	["templates/settings.json", ".claude/settings.json"],
	["templates/skills/lead/SKILL.md", ".claude/skills/lead/SKILL.md"],
	[
		"templates/skills/lead/wait-for-answer.py",
		".claude/skills/lead/wait-for-answer.py",
	],
	[
		"templates/skills/retrospective/SKILL.md",
		".claude/skills/retrospective/SKILL.md",
	],
];

for (const [template, copy] of COPIES) {
	test(`${copy} of this repository is the same as ${template}`, () => {
		assert.equal(read(copy), read(template));
	});
}

test("the settings hold the one entry that lets the waiting script run with no prompt, and nothing more", () => {
	const settings = JSON.parse(read("templates/settings.json"));

	assert.deepEqual(settings, { permissions: { allow: [PERMISSION] } });
});

test("the /lead skill names ask, answered and the waiting command", () => {
	const skill = read("templates/skills/lead/SKILL.md");

	assert.match(skill, /`look_up`, `ask`, `answered` and `handoff`/);
	assert.ok(skill.includes(`\`${WAITING_COMMAND}\``));
});

// The schema the tool registers, caught by a server that keeps it.
function retrospectiveSchema(): Record<string, z.ZodType> {
	let schema: Record<string, z.ZodType> | undefined;
	const server = {
		registerTool: (
			_name: string,
			config: { inputSchema: Record<string, z.ZodType> },
		) => {
			schema = config.inputSchema;
		},
	};
	new RetrospectiveTool().addTo(
		server as unknown as McpServer,
		{} as ToolAnswers,
	);
	assert.ok(schema !== undefined);
	return schema;
}

test("the /lead skill sends the agent to /retrospective when one is due, and when one is not held", () => {
	const skill = read("templates/skills/lead/SKILL.md");
	const lines = skill.replaceAll("\n  ", " ");

	assert.ok(
		lines.includes(
			"Tell the human, then run `/retrospective` before your next claim, unless the human says not now.",
		),
	);
	assert.ok(
		lines.includes(
			"**When the briefing says a retrospective is under way and not held,** run `/retrospective` too",
		),
	);
});

test("the /retrospective skill names each action of the tool", () => {
	const skill = read("templates/skills/retrospective/SKILL.md");
	const { action } = retrospectiveSchema();
	assert.ok(action !== undefined);
	const actions = action.description?.split(/, | or /) ?? [];

	assert.deepEqual(actions, [
		"start",
		"read",
		"kind",
		"sort",
		"suggest",
		"state",
	]);
	for (const action of actions) {
		assert.ok(skill.includes(`\`action\` set to \`${action}\``), action);
	}
});

test("the /retrospective skill names each field of the tool", () => {
	// The actions are set apart, so that a field named as an action does not
	// count as named as a field.
	const skill = read("templates/skills/retrospective/SKILL.md").replaceAll(
		/`action` set to `[a-z]+`/g,
		"",
	);
	const fields = [...Object.keys(retrospectiveSchema()), "item", "number"];

	for (const field of fields) {
		assert.ok(skill.includes(`\`${field}\``), field);
	}
	for (const state of ["in-effect", "helped", "withdrawn"]) {
		assert.ok(skill.includes(`\`${state}\``), state);
	}
});
