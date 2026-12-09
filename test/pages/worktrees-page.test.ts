import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import {
	type ListedClone,
	type ListedWorktree,
	type Listing,
	WorktreeScript,
} from "../../src/worktrees/worktree-script.ts";
import { Portal, task } from "../api/portal.ts";
import { WORKTREE_SCRIPT } from "../templates/worktree-clones.ts";
import { captured } from "./quality-portals.ts";

const COMMAND = `python3 ${WORKTREE_SCRIPT} install`;

// Stands in for the script: each run ends as the test last said.
class RunnerThatAnswers implements ScriptRunning {
	#end: ScriptEnd;

	constructor(listing: Listing) {
		this.#end = listingEnd(listing);
	}

	answerWith(listing: Listing): void {
		this.#end = listingEnd(listing);
	}

	refuseWith(refusal: string): void {
		const output = JSON.stringify({ refusal });
		this.#end = { kind: "ended", code: 1, output, errorOutput: "" };
	}

	async run(): Promise<ScriptEnd> {
		return this.#end;
	}
}

function listingEnd(listing: Listing): ScriptEnd {
	const output = JSON.stringify(listing);
	return { kind: "ended", code: 0, output, errorOutput: "" };
}

// The folders of a test: a scratch folder, removed after it, with the main
// folder of the clone in it.
function foldersFor(t: TestContext) {
	const parent = realpathSync(mkdtempSync(join(tmpdir(), "worktrees-page-")));
	t.after(() => rmSync(parent, { recursive: true, force: true }));
	const main = join(parent, "agents-portal");
	mkdirSync(main);
	return { parent, main, beside: (name: string) => `${main}-${name}` };
}

type Folders = ReturnType<typeof foldersFor>;

function cloneAt(main: string, fields: Partial<ListedClone> = {}): ListedClone {
	return {
		folder: main,
		mainBranch: "origin/main",
		lastFetch: "2026-12-04T11:58:00Z",
		changing: false,
		...fields,
	};
}

// A worktree as list writes it, with a name and a branch, nothing behind and
// nothing to do, unless the test says otherwise.
function worktree(
	fields: Partial<ListedWorktree> & { folder: string },
): ListedWorktree {
	return {
		name: "ui",
		main: false,
		gone: false,
		branch: "ui",
		head: "dee4f47",
		behind: 0,
		notPushed: 0,
		notCommitted: 0,
		ignored: [],
		ignoredCount: 0,
		upToDateRefusal: null,
		removeRefusal: null,
		...fields,
	};
}

function mainWorktree(main: string): ListedWorktree {
	return worktree({
		folder: main,
		name: null,
		main: true,
		branch: "main",
		upToDateRefusal: "The main folder is not changed.",
		removeRefusal: "The main folder is not changed.",
	});
}

type ListingParts = {
	readonly clone?: Partial<ListedClone>;
	readonly others?: (folders: Folders) => ListedWorktree[];
};

// The project AP, whose clone the stand-in lists: the main folder, then the
// other worktrees the test gives.
async function sceneListing(t: TestContext, parts: ListingParts = {}) {
	const folders = foldersFor(t);
	const runner = new RunnerThatAnswers(listingOf(folders, parts));
	return { portal: await portalWith(folders, runner), runner, folders };
}

// A portal with the project AP, whose clone at the main folder the runner
// lists.
async function portalWith(
	folders: Folders,
	runner: RunnerThatAnswers,
): Promise<Portal> {
	const portal = new Portal(undefined, {
		worktreeScript: new WorktreeScript(runner),
	});
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/clone", { folder: folders.main });
	return portal;
}

function listingOf(folders: Folders, { clone, others }: ListingParts): Listing {
	return {
		clone: cloneAt(folders.main, clone),
		worktrees: [mainWorktree(folders.main), ...(others?.(folders) ?? [])],
	};
}

async function worktreesPage(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP/worktrees");
	return text;
}

function textOf(markup: string): string {
	return plainTextOf(new Html(markup)).trim();
}

// The text of the panel's body before the table, or all of it with none.
function linesOf(page: string): string {
	const body = captured(
		/<div class="panel-body">([\s\S]*?)(<table|<\/div><\/section>)/,
		page,
	);
	return textOf(body);
}

// The rows of the table, each as its cells' markup.
function rowsOf(page: string): string[][] {
	const body = captured(/<tbody>([\s\S]*?)<\/tbody>/, page);
	return body
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			[...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
				([, cell]) => cell ?? "",
			),
		);
}

// The row whose folder cell starts so, as its cells' markup.
function rowCells(page: string, folderText: string): string[] {
	const row = rowsOf(page).find(([folder]) =>
		textOf(folder ?? "").startsWith(folderText),
	);
	assert.ok(row, `the table has a row for ${folderText}`);
	return row;
}

// The same, as its cells' text.
function rowTexts(page: string, folderText: string): string[] {
	return rowCells(page, folderText).map(textOf);
}

const FOLDER = 0;
const BRANCH = 1;
const SESSION = 2;
const BEHIND = 3;
const NOT_PUSHED = 4;
const NOT_COMMITTED = 5;
const LAST_WORKED = 6;
const REFUSALS = 7;

test("the page is served with its title, its head, and when it was loaded", async (t) => {
	const { portal } = await sceneListing(t);
	portal.atMinute(3);

	const page = await portal.getPage("/projects/AP/worktrees");

	assert.deepEqual(
		[
			page.status,
			page.contentType,
			captured(/<title>(.*)<\/title>/, page.text),
		],
		[200, "text/html; charset=utf-8", "AP Worktrees"],
	);
	assert.match(
		page.text,
		/<header class="page-head">\n<h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span> Worktrees<\/h1>\n<div class="status"><div class="freshness asof" title="This page does not update itself. Reload to see it as it is now."><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span>/,
	);
});

test("the page does not update itself", async (t) => {
	const { portal } = await sceneListing(t);

	const page = await worktreesPage(portal);

	assert.doesNotMatch(page, /<script/);
});

test("the page of an unknown project says so, with 404", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/ZZ/worktrees");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no project with the key ZZ/);
});

test("with no clone known the page says so, with the command", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The portal does not know where this project's clone is. Run this in the clone: ${COMMAND}`,
	);
	assert.match(page, /<h2>Worktrees<\/h2>/);
	assert.doesNotMatch(page, /<table/);
});

test("a clone whose folder is gone is said with its folder, and the command", async (t) => {
	const { portal, folders } = await sceneListing(t);
	rmSync(folders.main, { recursive: true });

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The clone was at ${folders.main}, and is not there now. Run this in the clone where it is now: ${COMMAND}`,
	);
	assert.doesNotMatch(page, /<table/);
});

test("a list that failed is said with the clone's folder and the line", async (t) => {
	const { portal, runner, folders } = await sceneListing(t);
	runner.refuseWith("Refused by the stand-in.");

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The worktrees of the clone at ${folders.main} could not be read: Refused by the stand-in.`,
	);
	assert.doesNotMatch(page, /<table/);
});

test("the line above the table says where the folders are, the branch behind is counted against, and when the clone last fetched", async (t) => {
	const { portal, folders } = await sceneListing(t);

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The clone's folders are in ${folders.parent}/. Behind is counted against origin/main as the clone last fetched it, at 11:58:00, 2 min ago. This page fetches nothing.`,
	);
});

test("with no last fetch known, the line says so", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		clone: { lastFetch: null },
	});

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The clone's folders are in ${folders.parent}/. Behind is counted against origin/main. When the clone last fetched is not known. This page fetches nothing.`,
	);
});

test("with no main branch named, the line says behind is not counted, with the command", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		clone: { mainBranch: null },
	});

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The clone's folders are in ${folders.parent}/. No main branch is named, so behind is not counted. Run this in the clone: ${COMMAND} This page fetches nothing.`,
	);
});

test("with a main branch named that is not there, behind is none in every row, and the line says to name another", async (t) => {
	const folders = foldersFor(t);
	const listing = listingOf(folders, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});
	const worktrees = listing.worktrees.map((listed) => ({
		...listed,
		behind: null,
	}));
	const runner = new RunnerThatAnswers({ ...listing, worktrees });
	const portal = await portalWith(folders, runner);

	const page = await worktreesPage(portal);

	assert.equal(
		linesOf(page),
		`The clone's folders are in ${folders.parent}/. The main branch origin/main is not there, so behind is not counted. Run this in the clone with --main-branch: ${COMMAND} This page fetches nothing.`,
	);
});

test("a last fetch after the page's time reads 0 s ago", async (t) => {
	const { portal } = await sceneListing(t, {
		clone: { lastFetch: "2026-12-04T12:00:07Z" },
	});

	const page = await worktreesPage(portal);

	assert.match(linesOf(page), /at 12:00:07, 0 s ago\./);
});

test("while a worktree is being changed, a line says so; otherwise it is not there", async (t) => {
	const changing = await sceneListing(t, { clone: { changing: true } });
	const still = await sceneListing(t);

	const pages = [
		await worktreesPage(changing.portal),
		await worktreesPage(still.portal),
	];

	const line =
		"A worktree of this clone is being changed. Reload to see when it is done.";
	assert.deepEqual(
		pages.map((page) => page.includes(line)),
		[true, false],
	);
});

for (const [count, words] of [
	[0, "none beside the main folder"],
	[1, "1 beside the main folder"],
	[4, "4 beside the main folder"],
	[1_200, "1,200 beside the main folder"],
] as const) {
	test(`the panel's head counts ${count} worktrees beside the main folder as "${words}"`, async (t) => {
		const { portal } = await sceneListing(t, {
			others: ({ beside }) =>
				Array.from({ length: count }, (_, index) =>
					worktree({ folder: beside(`w${index}`), name: `w${index}` }),
				),
		});

		const page = await worktreesPage(portal);

		assert.match(
			page,
			new RegExp(`<h2>Worktrees <span class="count">${words}</span></h2>`),
		);
	});
}

test("the count of the head takes in a worktree that is gone and one with no name", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside, parent }) => [
			worktree({ folder: beside("old"), name: "old", gone: true }),
			worktree({ folder: join(parent, "elsewhere"), name: null }),
		],
	});

	const page = await worktreesPage(portal);

	assert.match(page, /<span class="count">2 beside the main folder<\/span>/);
});

test("the table has the columns of the sample, the figures standing right", async (t) => {
	const { portal } = await sceneListing(t);

	const page = await worktreesPage(portal);

	assert.match(
		page,
		/<thead><tr><th>Folder<\/th><th>Branch<\/th><th>Session<\/th><th class="number">Behind<\/th><th class="number">Not pushed<\/th><th>Not committed<\/th><th>A session last worked<\/th><th><\/th><\/tr><\/thead>/,
	);
});

for (const [count, behind, notPushed, notCommitted, colour] of [
	[0, "0", "0", "nothing", "muted"],
	[1, "1", "1 commit", "1 file", "amber"],
	[5, "5", "5 commits", "5 files", "amber"],
	[1_200, "1,200", "1,200 commits", "1,200 files", "amber"],
] as const) {
	test(`the figures of ${count} read "${behind}", "${notPushed}" and "${notCommitted}", in ${colour}`, async (t) => {
		const { portal } = await sceneListing(t, {
			others: ({ beside }) => [
				worktree({
					folder: beside("ui"),
					behind: count,
					notPushed: count,
					notCommitted: count,
				}),
			],
		});

		const page = await worktreesPage(portal);

		const cells = rowCells(page, "agents-portal-ui");
		assert.deepEqual(
			[BEHIND, NOT_PUSHED, NOT_COMMITTED].map((column) => cells[column]),
			[behind, notPushed, notCommitted].map(
				(words) => `<span class="${colour}">${words}</span>`,
			),
		);
	});
}

test("a figure of none reads no data", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [
			worktree({ folder: beside("ui"), behind: null, notPushed: null }),
		],
	});

	const page = await worktreesPage(portal);

	const row = rowTexts(page, "agents-portal-ui");
	assert.deepEqual(
		[row[BEHIND], row[NOT_PUSHED], row[NOT_COMMITTED]],
		["no data", "no data", "nothing"],
	);
});

test("a worktree whose folder is gone reads so in place of the three figures", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [
			worktree({
				folder: beside("old"),
				name: "old",
				gone: true,
				notCommitted: null,
			}),
		],
	});

	const page = await worktreesPage(portal);

	assert.ok(
		page.includes(
			'<td colspan="3"><span class="muted">its folder is gone</span></td>',
		),
	);
	assert.deepEqual(rowTexts(page, "agents-portal-old").slice(BEHIND), [
		"its folder is gone",
		"none known",
		"",
	]);
});

test("the Folder column has the last part of a folder beside the main folder, and the whole path of one elsewhere", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside, parent }) => [
			worktree({ folder: beside("ui") }),
			worktree({ folder: join(parent, "deeper", "ui"), name: null }),
		],
	});

	const page = await worktreesPage(portal);

	assert.deepEqual(
		rowsOf(page).map(([folder]) => textOf(folder ?? "")),
		[
			"agents-portal main folder",
			"agents-portal-ui",
			join(folders.parent, "deeper", "ui"),
		],
	);
});

test("the main folder has its mark, in blue, and shows nothing in place of the buttons", async (t) => {
	const { portal } = await sceneListing(t);

	const page = await worktreesPage(portal);

	const cells = rowCells(page, "agents-portal");
	assert.deepEqual(
		[cells[FOLDER], cells[REFUSALS]],
		[
			'<span class="folder">agents-portal</span> <span class="mark blue">main folder</span>',
			"",
		],
	);
});

test("a worktree with no branch reads none and its head, with the mark no branch in grey", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [
			worktree({
				folder: beside("service"),
				name: "service",
				branch: null,
				upToDateRefusal: "A worktree with no branch is not changed.",
				removeRefusal: "A worktree with no branch is not changed.",
			}),
		],
	});

	const page = await worktreesPage(portal);

	const cells = rowCells(page, "agents-portal-service");
	assert.deepEqual(
		[cells[FOLDER], cells[BRANCH]],
		[
			'<span class="folder">agents-portal-service</span> <span class="mark grey">no branch</span>',
			'<span class="muted">none, at dee4f47</span>',
		],
	);
});

test("a row with no name shows its refusal once, and no start command", async (t) => {
	const line = "This worktree was not made under a name.";
	const { portal } = await sceneListing(t, {
		others: ({ parent }) => [
			worktree({
				folder: join(parent, "elsewhere"),
				name: null,
				branch: "other",
				upToDateRefusal: line,
				removeRefusal: line,
			}),
		],
	});

	const page = await worktreesPage(portal);

	const cells = rowCells(page, "elsewhere");
	assert.equal(cells[REFUSALS], `<span class="why small muted">${line}</span>`);
	assert.equal(textOf(cells[SESSION] ?? ""), "no live session");
});

test("a row whose two refusals differ shows each, bringing up to date first", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [
			worktree({
				folder: beside("old"),
				name: "old",
				gone: true,
				upToDateRefusal: "Its folder is gone: remove it.",
				removeRefusal: "1 commit of old is not pushed.",
			}),
		],
	});

	const page = await worktreesPage(portal);

	assert.equal(
		rowCells(page, "agents-portal-old").at(-1),
		'<span class="why small muted">Its folder is gone: remove it.</span><span class="why small muted">1 commit of old is not pushed.</span>',
	);
});

test("a row with no refusal shows nothing in place of the buttons, and no mark can be removed", async (t) => {
	const { portal } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});

	const page = await worktreesPage(portal);

	assert.equal(rowCells(page, "agents-portal-ui")[REFUSALS], "");
	assert.doesNotMatch(page, /can be removed|<button|A new worktree/);
});

test("a row with no live session reads so, with its start command", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});

	const page = await worktreesPage(portal);

	assert.equal(
		rowCells(page, "agents-portal-ui")[SESSION],
		`<span class="muted">no live session</span><span class="start small muted">Start one: <code>cd ${folders.beside("ui")} &amp;&amp; claude</code></span>`,
	);
});

test("a live session at work is linked to its page with its name, and the work item it holds under it with its kind's mark", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});
	const ui = folders.beside("ui");
	await portal.post("/projects/AP/lead", { agent: "Claude Code", folder: ui });
	await portal.post("/projects/AP/items", {
		...task("The public site's page"),
		kind: "feature",
		session: 1,
		claim: true,
		sessionName: "public site page",
	});

	const page = await worktreesPage(portal);

	assert.equal(
		rowCells(page, "agents-portal-ui")[SESSION],
		'<div><a class="s-link" href="/projects/AP/sessions/1"><span class="s-num">1</span> <span class="s-name">public site page</span></a><div class="small"><a href="/projects/AP/items/AP-1">AP-1</a> <span class="mark blue">feature</span> The public site&#39;s page</div></div>',
	);
});

test("two live sessions in a worktree are each named, the lowest number first, one holding nothing", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});
	const ui = folders.beside("ui");
	await portal.post("/projects/AP/lead", { agent: "Claude Code", folder: ui });
	await portal.post("/projects/AP/lead", { agent: "Claude Code", folder: ui });
	await portal.post("/projects/AP/items", {
		...task("A task"),
		session: 2,
		claim: true,
	});

	const page = await worktreesPage(portal);

	assert.equal(
		textOf(rowCells(page, "agents-portal-ui")[SESSION] ?? ""),
		"1holds nothing2AP-1 task A task",
	);
});

test("the last time a session worked there is written with how long ago, and none known with no session", async (t) => {
	const { portal, folders } = await sceneListing(t, {
		others: ({ beside }) => [worktree({ folder: beside("ui") })],
	});
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		folder: folders.main,
	});
	portal.atMinute(3);

	const page = await worktreesPage(portal);

	assert.deepEqual(
		[
			rowTexts(page, "agents-portal main")[LAST_WORKED],
			rowTexts(page, "agents-portal-ui")[LAST_WORKED],
		],
		["12:00:00, 3 min ago", "none known"],
	);
});

test("the Project page's head links to the Worktrees page beside Activity and Quality", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { text } = await portal.getPage("/projects/AP");

	assert.match(
		text,
		/<div class="links"><a href="\/projects\/AP\/activity">Activity<\/a> <span class="muted">·<\/span> <a href="\/projects\/AP\/totals">Quality<\/a> <span class="muted">·<\/span> <a href="\/projects\/AP\/worktrees">Worktrees<\/a><\/div>/,
	);
});

test("the rows of the Projects page keep their two links, with none to the Worktrees page", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { text } = await portal.getPage("/");

	assert.doesNotMatch(text, /worktrees/);
});
