import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import type {
	ListedClone,
	ListedWorktree,
	Listing,
} from "../../src/worktrees/worktree-script.ts";
import { Portal } from "../api/portal.ts";
import { WORKTREE_SCRIPT } from "../templates/worktree-clones.ts";
import { worktreeScriptRunBy } from "../worktrees/stand-ins.ts";
import { captured } from "./quality-portals.ts";

// The helpers of the tests of the Worktrees page: a portal whose script a
// stand-in answers, and the parts of the page they read.

export const COMMAND = `python3 ${WORKTREE_SCRIPT} install`;

// Stands in for the script: each run ends as the test last said.
export class RunnerThatAnswers implements ScriptRunning {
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

export function listingEnd(listing: Listing): ScriptEnd {
	const output = JSON.stringify(listing);
	return { kind: "ended", code: 0, output, errorOutput: "" };
}

// The folders of a test: a scratch folder, removed after it, with the main
// folder of the clone in it.
export function foldersFor(t: TestContext) {
	const parent = realpathSync(mkdtempSync(join(tmpdir(), "worktrees-page-")));
	t.after(() => rmSync(parent, { recursive: true, force: true }));
	const main = join(parent, "agents-portal");
	mkdirSync(main);
	return { parent, main, beside: (name: string) => `${main}-${name}` };
}

export type Folders = ReturnType<typeof foldersFor>;

export function cloneAt(
	main: string,
	fields: Partial<ListedClone> = {},
): ListedClone {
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
export function worktree(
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

export function mainWorktree(main: string): ListedWorktree {
	return worktree({
		folder: main,
		name: null,
		main: true,
		branch: "main",
		upToDateRefusal: "The main folder is not changed.",
		removeRefusal: "The main folder is not changed.",
	});
}

export type ListingParts = {
	readonly clone?: Partial<ListedClone>;
	readonly others?: (folders: Folders) => ListedWorktree[];
};

// The project AP, whose clone the stand-in lists: the main folder, then the
// other worktrees the test gives.
export async function sceneListing(t: TestContext, parts: ListingParts = {}) {
	const folders = foldersFor(t);
	const runner = new RunnerThatAnswers(listingOf(folders, parts));
	return { portal: await portalWith(folders, runner), runner, folders };
}

// A portal with the project AP, whose clone at the main folder the runner
// lists.
export async function portalWith(
	folders: Folders,
	runner: RunnerThatAnswers,
): Promise<Portal> {
	const portal = new Portal(undefined, {
		worktreeScript: worktreeScriptRunBy(runner),
	});
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/clone", { folder: folders.main });
	return portal;
}

export function listingOf(
	folders: Folders,
	{ clone, others }: ListingParts,
): Listing {
	return {
		clone: cloneAt(folders.main, clone),
		worktrees: [mainWorktree(folders.main), ...(others?.(folders) ?? [])],
	};
}

export async function worktreesPage(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP/worktrees");
	return text;
}

export function textOf(markup: string): string {
	return plainTextOf(new Html(markup)).trim();
}

// The text of the panel's body before the table, or all of it with none.
export function linesOf(page: string): string {
	const body = captured(
		/<div class="panel-body">([\s\S]*?)(<table|<\/div><\/section>)/,
		page,
	);
	return textOf(body);
}

// The rows of the table, each as its cells' markup.
export function rowsOf(page: string): string[][] {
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
export function rowCells(page: string, folderText: string): string[] {
	const row = rowsOf(page).find(([folder]) =>
		textOf(folder ?? "").startsWith(folderText),
	);
	assert.ok(row, `the table has a row for ${folderText}`);
	return row;
}

// The same, as its cells' text.
export function rowTexts(page: string, folderText: string): string[] {
	return rowCells(page, folderText).map(textOf);
}

export const NO_NAME_LINE = "This worktree was not made under a name.";
export const NOT_PUSHED_LINE = "1 commit of ui is not pushed.";

export const FOLDER = 0;
export const BRANCH = 1;
export const SESSION = 2;
export const BEHIND = 3;
export const NOT_PUSHED = 4;
export const NOT_COMMITTED = 5;
export const LAST_WORKED = 6;
export const REFUSALS = 7;
