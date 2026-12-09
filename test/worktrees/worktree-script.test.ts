import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";
import { WorktreeScriptFailedError } from "../../src/worktrees/worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "../../src/worktrees/worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "../../src/worktrees/worktrees-not-read-in-time-error.ts";

const LISTING = {
	clone: {
		folder: "/home/me/agents-portal",
		mainBranch: "origin/main",
		lastFetch: null,
		changing: false,
	},
	worktrees: [],
};

// A runner that ends every run as the test says, and keeps what it was asked.
class RunnerThatEnds implements ScriptRunning {
	readonly asked: { folder: string; args: readonly string[] }[] = [];
	readonly #end: ScriptEnd;

	constructor(end: ScriptEnd) {
		this.#end = end;
	}

	async run(folder: string, args: readonly string[]): Promise<ScriptEnd> {
		this.asked.push({ folder, args });
		return this.#end;
	}
}

function ended(code: number, output: string, errorOutput = ""): ScriptEnd {
	return { kind: "ended", code, output, errorOutput };
}

function listWith(end: ScriptEnd) {
	return new WorktreeScript(new RunnerThatEnds(end)).list("/home/me/x");
}

test("list runs the script's list with --json, in the folder", async () => {
	const runner = new RunnerThatEnds(ended(0, JSON.stringify(LISTING)));

	await new WorktreeScript(runner).list("/home/me/agents portal");

	assert.deepEqual(runner.asked, [
		{ folder: "/home/me/agents portal", args: ["list", "--json"] },
	]);
});

test("a run that ends with 0 and its answer gives the clone and its worktrees as list has them", async () => {
	const listing = await listWith(ended(0, JSON.stringify(LISTING)));

	assert.deepEqual(listing, LISTING);
});

test("each field of a worktree is read as list writes it", async () => {
	const worktree = {
		folder: "/home/me/agents-portal-ui",
		name: "ui",
		main: false,
		gone: false,
		branch: "ui",
		head: "dee4f47",
		behind: 2,
		notPushed: 1,
		notCommitted: 5,
		ignored: ["node_modules/"],
		ignoredCount: 1,
		upToDateRefusal: "5 files there are not committed.",
		removeRefusal: "5 files there are not committed.",
	};
	const written = { ...LISTING, worktrees: [worktree] };

	const listing = await listWith(ended(0, JSON.stringify(written)));

	assert.deepEqual(listing.worktrees, [worktree]);
});

test("a worktree whose folder is gone is read with none for what is read from its folder", async () => {
	const gone = {
		folder: "/home/me/agents-portal-old",
		name: "old",
		main: false,
		gone: true,
		branch: null,
		head: null,
		behind: null,
		notPushed: null,
		notCommitted: null,
		ignored: null,
		ignoredCount: null,
		upToDateRefusal: null,
		removeRefusal: null,
	};
	const written = { ...LISTING, worktrees: [gone] };

	const listing = await listWith(ended(0, JSON.stringify(written)));

	assert.deepEqual(listing.worktrees, [gone]);
});

test("a main branch of none is read as null", async () => {
	const unnamed = { ...LISTING, clone: { ...LISTING.clone, mainBranch: null } };

	const listing = await listWith(ended(0, JSON.stringify(unnamed)));

	assert.equal(listing.clone.mainBranch, null);
});

test("a run that ends with 1 and a refusal is refused with the script's line", async () => {
	const refusal = JSON.stringify({
		refusal: "A bare clone has no main folder.",
	});

	await assert.rejects(
		listWith(ended(1, refusal)),
		new WorktreeScriptRefusedError("A bare clone has no main folder."),
	);
});

test("any other end is a failure, with the last line of the error output", async () => {
	const ends = [
		ended(1, "", "a first line\ngit worktree failed: fatal\n"),
		ended(0, "not JSON", "a first line\ngit worktree failed: fatal\n"),
		ended(0, JSON.stringify({ clone: {} }), "git worktree failed: fatal"),
		ended(2, JSON.stringify(LISTING), "git worktree failed: fatal\n\n"),
		ended(1, JSON.stringify({ refusal: 7 }), "git worktree failed: fatal"),
	];

	for (const end of ends) {
		await assert.rejects(
			listWith(end),
			new WorktreeScriptFailedError("git worktree failed: fatal"),
		);
	}
});

test("a failure with nothing on the error output says the script failed, and nothing after", async () => {
	await assert.rejects(listWith(ended(3, "")), {
		message: "The worktree script failed:",
	});
});

test("a run stopped at its limit says the worktrees could not be read within it", async () => {
	const stopped: ScriptEnd = {
		kind: "stopped",
		limit: Temporal.Duration.from({ seconds: 20 }),
	};

	await assert.rejects(
		listWith(stopped),
		new WorktreesNotReadInTimeError(Temporal.Duration.from({ seconds: 20 })),
	);
	await assert.rejects(listWith(stopped), {
		message: "The worktrees there could not be read within 20 seconds.",
	});
});
