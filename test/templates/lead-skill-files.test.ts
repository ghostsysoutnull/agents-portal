import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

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
