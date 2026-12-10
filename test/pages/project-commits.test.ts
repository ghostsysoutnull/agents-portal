import assert from "node:assert/strict";
import { test } from "node:test";
import { commitsNotPushedLine } from "../../src/pages/commits-not-pushed-line.ts";
import type { CommitsNotPushedAnswer } from "../../src/pages/project-answer.ts";
import { Portal } from "../api/portal.ts";

function lineOf(notPushed: CommitsNotPushedAnswer | undefined): string {
	return commitsNotPushedLine(notPushed).toString();
}

const LINES: ReadonlyArray<
	readonly [CommitsNotPushedAnswer | undefined, string]
> = [
	[undefined, '<p class="muted">Commits: no data.</p>'],
	[
		{ count: 0, branches: [] },
		'<p class="muted">No commit waits to be pushed.</p>',
	],
	[
		{ count: 3, branches: [{ name: "main", count: 3 }] },
		"<p>3 commits not pushed, on main.</p>",
	],
	[
		{ count: 1, branches: [{ name: "main", count: 1 }] },
		"<p>1 commit not pushed, on main.</p>",
	],
	[
		{
			count: 5,
			branches: [
				{ name: "main", count: 3 },
				{ name: "next", count: 4 },
			],
		},
		"<p>5 commits not pushed: 3 on main, 4 on next.</p>",
	],
	[
		{
			count: 1,
			branches: [
				{ name: "main", count: 1 },
				{ name: "next", count: 1 },
			],
		},
		"<p>1 commit not pushed: 1 on main, 1 on next.</p>",
	],
	[{ count: 3, branches: [] }, "<p>3 commits not pushed.</p>"],
];

for (const [notPushed, line] of LINES) {
	test(`the commits not pushed ${JSON.stringify(notPushed)} read ${line}`, () => {
		assert.equal(lineOf(notPushed), line);
	});
}

test("the line on commits stands in the head, after the counts", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { text } = await portal.getPage("/projects/AP");

	assert.match(
		text,
		/<div class="figures mini">.*<\/div><\/div>\n<div class="muted small"><p class="muted">Commits: no data\.<\/p><\/div>\n<\/div>/,
	);
});

test("the line on commits is written from what the project address answers", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	const commit = "c1".padStart(40, "0");
	await portal.post("/projects/AP/repository", {
		commits: [
			{
				id: commit,
				parents: [],
				message: "a change",
				author: "Ada Lovelace",
				at: "2026-12-04T12:00:00Z",
			},
		],
		branches: [{ name: "main", tip: commit }],
	});

	const { text } = await portal.getPage("/projects/AP");

	assert.match(
		text,
		/<div class="muted small"><p>1 commit not pushed, on main\.<\/p><\/div>/,
	);
});
