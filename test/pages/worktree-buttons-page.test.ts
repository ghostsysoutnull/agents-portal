import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import type { ListedWorktree } from "../../src/worktrees/worktree-script.ts";
import { Portal } from "../api/portal.ts";
import {
	FOLDER,
	NOT_PUSHED_LINE,
	rowCells,
	sceneListing,
	textOf,
	worktree,
	worktreesPage,
} from "./worktrees-scene.ts";

const BRING_UP_TO_DATE = `<button type="button" autocomplete="off" data-wt-action="bring-up-to-date" data-wt-address="/api/projects/AP/worktrees/ui/bring-up-to-date">Bring up to date</button>`;
const BRING_UP_TO_DATE_GREYED = BRING_UP_TO_DATE.replace(
	">Bring",
	" disabled>Bring",
);
const REMOVE = `<button type="button" autocomplete="off" class="remove" data-wt-opens>Remove</button>`;
const REMOVE_GREYED = `<button type="button" autocomplete="off" class="remove" data-wt-opens disabled>Remove</button>`;

// The page with AP's clone listing its main folder and the worktree ui, as
// the test gives it.
async function pageWithUi(
	t: TestContext,
	fields: Partial<ListedWorktree> = {},
): Promise<string> {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui"), ...fields })],
	});
	return worktreesPage(portal);
}

// The last cell of the row of ui, whatever the cells of its figures.
function actsOf(page: string): string {
	return rowCells(page, "agents-portal-ui").at(-1) ?? "";
}

// The box that Remove opens, in the row of ui.
function boxOf(page: string): string {
	const acts = actsOf(page);
	return /<dialog class="ask">([\s\S]*)<\/dialog>/.exec(acts)?.[1] ?? "";
}

test("a worktree with a name, a branch and no refusal has both buttons working, the mark can be removed, and the box Remove opens", async (t) => {
	const page = await pageWithUi(t);

	const cells = rowCells(page, "agents-portal-ui");
	assert.equal(
		cells[FOLDER],
		'<span class="folder">agents-portal-ui</span> <span class="mark green">can be removed</span>',
	);
	assert.ok(
		cells
			.at(-1)
			?.startsWith(`${BRING_UP_TO_DATE}${REMOVE}<dialog class="ask">`),
	);
	assert.ok(page.includes('<td class="acts" data-wt-place="row:ui">'));
});

test("a button whose refusal is not none is greyed with the line under it, and the other works", async (t) => {
	const page = await pageWithUi(t, {
		gone: true,
		upToDateRefusal: "Its folder is gone: remove it.",
	});

	const acts = actsOf(page);
	assert.ok(
		acts.startsWith(
			`${BRING_UP_TO_DATE_GREYED}${REMOVE}<span class="why small muted">Its folder is gone: remove it.</span><dialog class="ask">`,
		),
	);
});

test("a Remove that is refused is greyed with its line, opens no box, and there is no mark can be removed", async (t) => {
	const page = await pageWithUi(t, { removeRefusal: NOT_PUSHED_LINE });

	const cells = rowCells(page, "agents-portal-ui");
	assert.deepEqual(
		[textOf(cells[FOLDER] ?? ""), cells.at(-1)],
		[
			"agents-portal-ui",
			`${BRING_UP_TO_DATE}${REMOVE_GREYED}<span class="why small muted">${NOT_PUSHED_LINE}</span>`,
		],
	);
});

test("two refusals that differ stand under the greyed buttons each, bringing up to date first", async (t) => {
	const page = await pageWithUi(t, {
		upToDateRefusal: "A rebase is under way there.",
		removeRefusal: NOT_PUSHED_LINE,
	});

	assert.equal(
		actsOf(page),
		`${BRING_UP_TO_DATE_GREYED}${REMOVE_GREYED}<span class="why small muted">A rebase is under way there.</span><span class="why small muted">${NOT_PUSHED_LINE}</span>`,
	);
});

test("a live session at work greys both buttons, with its line once under them", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		folder: folders.beside("ui"),
	});

	const page = await worktreesPage(portal);

	assert.equal(
		actsOf(page),
		`${BRING_UP_TO_DATE_GREYED}${REMOVE_GREYED}<span class="why small muted">Session 1 works here.</span>`,
	);
});

test("a worktree with no branch has no buttons, only its line", async (t) => {
	const line = "A worktree with no branch is not changed.";
	const page = await pageWithUi(t, {
		branch: null,
		upToDateRefusal: line,
		removeRefusal: line,
	});

	assert.equal(actsOf(page), `<span class="why small muted">${line}</span>`);
});

test("while a worktree of the clone is being changed, every button and the box for the name are greyed, Remove opens no box, and there is no mark can be removed", async (t) => {
	const { portal } = await sceneListing(t, {
		clone: { changing: true },
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});

	const page = await worktreesPage(portal);

	const cells = rowCells(page, "agents-portal-ui");
	assert.equal(textOf(cells[FOLDER] ?? ""), "agents-portal-ui");
	assert.equal(actsOf(page), `${BRING_UP_TO_DATE_GREYED}${REMOVE_GREYED}`);
	assert.match(
		page,
		/<input id="wt-name" type="text" autocomplete="off" aria-describedby="wt-hint" disabled>/,
	);
	assert.match(
		page,
		/data-wt-address="\/api\/projects\/AP\/worktrees" disabled>Make it<\/button>/,
	);
});

test("the panel A new worktree has the box for the name and Make it, which calls the project's worktrees, under the panel of the worktrees", async (t) => {
	const page = await pageWithUi(t);

	const newPanel =
		/<section class="panel"><h2>A new worktree<\/h2>[\s\S]*?<\/section>/.exec(
			page,
		)?.[0] ?? "";
	assert.ok(newPanel.includes('<div data-wt-place="make">'));
	assert.ok(
		newPanel.includes(
			'<form class="new-wt"><label for="wt-name">Name</label> <input id="wt-name" type="text" autocomplete="off" aria-describedby="wt-hint"> <button type="button" autocomplete="off" data-wt-action="make" data-wt-address="/api/projects/AP/worktrees">Make it</button></form>',
		),
	);
	assert.ok(page.indexOf("</table>") < page.indexOf("A new worktree</h2>"));
});

test("the panel says what a making does, with the main folder's name and the main branch, or the main branch with none named", async (t) => {
	const named = await sceneListing(t);
	const unnamed = await sceneListing(t, { clone: { mainBranch: null } });

	const hints = [
		await worktreesPage(named.portal),
		await worktreesPage(unnamed.portal),
	].map((page) =>
		textOf(
			/<p class="muted small" id="wt-hint">([\s\S]*?)<\/p>/.exec(page)?.[1] ??
				"",
		),
	);

	assert.deepEqual(hints, [
		"Makes the folder agents-portal- and the name beside the main folder, on a new branch of that name, which starts at origin/main, fetched first when it is on a remote. Then runs this project's own steps for a worktree. It can take a minute.",
		"Makes the folder agents-portal- and the name beside the main folder, on a new branch of that name, which starts at the main branch, fetched first when it is on a remote. Then runs this project's own steps for a worktree. It can take a minute.",
	]);
});

test("with no clone listed there is neither the panel A new worktree nor a button, and the place of what was done stands all the same", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await worktreesPage(portal);

	assert.doesNotMatch(page, /A new worktree|<button/);
	assert.match(page, /<div class="panel-body">\n<div id="wt-said"><\/div>/);
});

test("the place where the page says what was done stands above the table", async (t) => {
	const page = await pageWithUi(t);

	assert.match(page, /<div id="wt-said"><\/div>\n<table class="live wt">/);
});

test("the box asks to remove the folder and its branch, and names the entries git ignores, which go with it", async (t) => {
	const page = await pageWithUi(t, {
		ignored: ["node_modules/", ".claude/settings.local.json"],
		ignoredCount: 2,
	});

	assert.equal(
		boxOf(page),
		`
<header>Remove agents-portal-ui and its branch ui?</header>
<div>
<p>No session works in it, nothing in it waits to be committed, and every commit of it is pushed.</p>
<p>These go with the folder. Git ignores them, so nothing else has them:</p>
<ul><li><code>node_modules/</code></li><li><code>.claude/settings.local.json</code></li></ul>
<button type="button" autocomplete="off" class="remove" data-wt-action="remove" data-wt-address="/api/projects/AP/worktrees/ui/remove">Remove it</button> <button type="button" autocomplete="off" data-wt-closes>Keep it</button>
</div>
`,
	);
});

for (const [count, words] of [
	[11, "and 1 more"],
	[1_210, "and 1,200 more"],
] as const) {
	test(`with ${count} entries ignored the box names the first 10 and says "${words}"`, async (t) => {
		const ignored = Array.from(
			{ length: 10 },
			(_, index) => `file-${index}.log`,
		);
		const page = await pageWithUi(t, { ignored, ignoredCount: count });

		const entries = [...boxOf(page).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(
			([, entry]) => textOf(entry ?? ""),
		);
		assert.deepEqual(entries, [...ignored, words]);
	});
}

test("with nothing ignored, or the folder gone, the box names no entry", async (t) => {
	const none = await pageWithUi(t);
	const gone = await pageWithUi(t, {
		gone: true,
		ignored: null,
		ignoredCount: null,
	});

	assert.deepEqual(
		[none, gone].map((page) => /Git ignores|<ul>/.test(boxOf(page))),
		[false, false],
	);
});

test("an entry git ignores is written as it is, its markup escaped", async (t) => {
	const page = await pageWithUi(t, { ignored: ["<b>&.txt"], ignoredCount: 1 });

	assert.ok(boxOf(page).includes("<li><code>&lt;b&gt;&amp;.txt</code></li>"));
});

test("every button and box of the page is marked autocomplete off, so that a browser keeps no greyed state or name across a reload", async (t) => {
	const page = await pageWithUi(t);

	const controls = [...page.matchAll(/<(?:button|input)\b[^>]*>/g)].map(
		([tag]) => tag,
	);
	assert.deepEqual(
		[
			controls.length,
			controls.filter((tag) => !tag.includes('autocomplete="off"')),
		],
		[6, []],
	);
});

test("the page's script keeps its line in the tab's storage under the project", async (t) => {
	const page = await pageWithUi(t);

	assert.ok(page.includes('const SAID_KEY = "worktrees-said:AP";'));
});
