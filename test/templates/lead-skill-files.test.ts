import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import { RetrospectiveTool } from "../../src/mcp/retrospective-tool.ts";
import type { ToolAnswers } from "../../src/mcp/tool-answers.ts";

const TOP = resolve(import.meta.dirname, "../..");

const WAITING_COMMAND = "python3 .claude/skills/lead/wait-for-answer.py N";
const TAB_TITLE_COMMAND = "python3 .claude/skills/lead/tab-title.py N";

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
	["templates/skills/lead/tab-title.py", ".claude/skills/lead/tab-title.py"],
	["templates/skills/handoff/SKILL.md", ".claude/skills/handoff/SKILL.md"],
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

const SETTINGS = `{
	"env": { "CLAUDE_CODE_DISABLE_TERMINAL_TITLE": "1" },
	"permissions": {
		"allow": [
			"Bash(python3 .claude/skills/lead/wait-for-answer.py *)",
			"Bash(python3 .claude/skills/lead/tab-title.py *)"
		]
	}
}
`;

test("the settings stop Claude Code's own title and let the two scripts run with no prompt, and nothing more, as the design prints them", () => {
	assert.equal(read("templates/settings.json"), SETTINGS);
});

test("the /lead skill names ask, answered, tell, handing_off and the waiting command", () => {
	const skill = read("templates/skills/lead/SKILL.md");

	assert.match(
		skill,
		/`look_up`, `ask`, `answered`, `tell`,\s+`handing_off` and `handoff`/,
	);
	assert.ok(skill.includes(`\`${WAITING_COMMAND}\``));
});

test("both /lead skills have the part Telling the human right after Asking the human", () => {
	for (const path of LEAD_SKILLS) {
		const headings: readonly string[] = read(path).match(/^## .*$/gm) ?? [];

		const asking = headings.indexOf("## Asking the human");
		assert.equal(headings[asking + 1], "## Telling the human", path);
		assert.match(
			joinedLines(path),
			/\*\*Only the session's main agent tells\.\*\*/,
			path,
		);
	}
});

const LEAD_SKILLS = [
	"templates/skills/lead/SKILL.md",
	".claude/skills/lead/SKILL.md",
];

// The skill's text with its lines joined, so that a sentence reads whole
// wherever it is wrapped.
function joinedLines(path: string): string {
	return read(path).replaceAll("\n  ", " ");
}

// The step of a skill that starts so, with its lines joined.
function step(path: string, start: string): string {
	const steps = read(path).split(/\n(?=\d+\. )/);
	return (steps.find((one) => one.startsWith(start)) ?? "").replaceAll(
		"\n   ",
		" ",
	);
}

test("the /lead skill sets the tab's title in the step after the one on keeping the session's number", () => {
	const path = "templates/skills/lead/SKILL.md";

	const title = step(path, "3. ");

	assert.ok(step(path, "2. ").startsWith("2. **Keep the session's number.**"));
	assert.ok(
		title.includes(`run \`${TAB_TITLE_COMMAND}\` with your session's number`),
	);
	assert.ok(title.includes("Whatever it prints, go on."));
});

test("the /lead skill runs the tab's title again after a claim that gave a name", () => {
	const lines = joinedLines("templates/skills/lead/SKILL.md");

	assert.ok(
		lines.includes(
			`After a claim to which you gave a name, run \`${TAB_TITLE_COMMAND}\` again.`,
		),
	);
});

test("the /handoff skill sets the tab's title in the step after the one on a refused call, once the handoff is confirmed", () => {
	const path = "templates/skills/handoff/SKILL.md";

	const title = step(path, "6. ");

	assert.ok(step(path, "5. ").startsWith("5. **If the call is refused,**"));
	assert.ok(
		title.startsWith("6. **Once the portal has confirmed the handoff,"),
	);
	assert.ok(
		title.includes(`run \`${TAB_TITLE_COMMAND}\` with your session's number`),
	);
	assert.ok(title.includes("if the script is not there, go on."));
});

test("the /handoff skill's first step calls handing_off, and the steps it names elsewhere moved with it", () => {
	const path = "templates/skills/handoff/SKILL.md";
	const lines = joinedLines(path);

	assert.ok(
		step(path, "1. ").startsWith(
			"1. **Say the handoff has started:** call `handing_off` with your session's number, before anything else.",
		),
	);
	assert.ok(step(path, "3. ").includes("in the call of step 4."));
	assert.ok(step(path, "4. ").startsWith("4. **Call `handoff`**"));
	assert.ok(
		lines.includes(
			"Do steps 1 to 3, then start it with everything step 4 names",
		),
	);
	assert.ok(lines.includes("does step 6. Go on at step 7 with its report."));
	assert.ok(lines.includes("then do steps 4 to 6 yourself."));
});

const CLOSED_QUESTION_LINE =
	"For `asked again` or `handed off`, you went on already: leave it.";

const TERMINAL_LINE =
	"**When the human types anything at the terminal while a question waits,** an answer or not, stop the waiting command, then call `answered` with the question's number and what the human typed. Only that closes the question: what you do on the portal leaves it open, and a tap on Telegram would later wake you with an answer you no longer need.";

for (const skill of LEAD_SKILLS) {
	test(`${skill} says only an answer through answered closes a question, and leaves the closings it no longer has`, () => {
		const lines = joinedLines(skill);

		assert.ok(lines.includes(CLOSED_QUESTION_LINE));
		assert.ok(lines.includes(TERMINAL_LINE));
		assert.equal(lines.includes("went on with other work"), false);
	});
}

const QUESTION_IN_FULL_LINES = [
	"**Write every question in full at the terminal, always,** with all its parts and options, as the last message of your turn: the human reads it there, and Telegram carries only a copy. A line that says the question is on Telegram is not the question.",
	`**Before you write it, call \`ask\`** with the same text. The portal makes the buttons from the text: write each numbered question on a line that starts with its number and a full stop, and each option on a line of its own that starts with its capital letter, a full stop and a space, such as \`B. Put the folder first\`. A mark for the option you prefer, such as ⭐, comes after the letter: \`A. ⭐ Keep the folder\`. Pass \`options\` only for a question whose options are not such lines. When \`ask\`'s answer starts with \`Recorded question N.\`, run \`${WAITING_COMMAND}\` in the background, from the top of the repository. Then write the question and end your turn. When \`ask\` answers anything else, a refusal or no answer, write the question and end your turn: the human answers at the terminal.`,
	"for `was found dead`, ask again, as a new question.",
	"**Every turn you end while a question waits ends with that question in full,** as its last message, whatever woke you: a sub-agent, a message or the waiting command.",
];

for (const skill of LEAD_SKILLS) {
	test(`${skill} says to write every question in full at the terminal, as the last message of each turn while it waits`, () => {
		const lines = joinedLines(skill);

		for (const line of QUESTION_IN_FULL_LINES) {
			assert.ok(lines.includes(line), line);
		}
		const places = QUESTION_IN_FULL_LINES.map((line) => lines.indexOf(line));
		assert.deepEqual(
			places,
			[...places].sort((one, other) => one - other),
			"in the order of the design",
		);
		assert.equal(
			lines.includes("Write the question at the terminal first"),
			false,
		);
		assert.equal(lines.includes("ask again at the terminal"), false);
	});

	test(`${skill} no longer says to pass the letters or the one option Z`, () => {
		const lines = joinedLines(skill);

		assert.equal(lines.includes("Pass the letters"), false);
		assert.equal(lines.includes("pass the one option"), false);
	});
}

test("the /lead skill ends Asking the human with the turn that ends while a question waits", () => {
	const part = read("templates/skills/lead/SKILL.md")
		.split("## Asking the human\n")[1]
		?.split("\n## ")[0]
		?.trimEnd();

	assert.ok(
		part?.endsWith("a sub-agent, a message or the waiting command."),
		part,
	);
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
	const lines = joinedLines("templates/skills/lead/SKILL.md");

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
