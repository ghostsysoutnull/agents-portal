import assert from "node:assert/strict";
import { test } from "node:test";
import { NoSuchWorktreeError } from "../../src/worktrees/no-such-worktree-error.ts";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import { WorktreeChangeStoppedError } from "../../src/worktrees/worktree-change-stopped-error.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";
import { WorktreeScriptFailedError } from "../../src/worktrees/worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "../../src/worktrees/worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "../../src/worktrees/worktrees-not-read-in-time-error.ts";
import { worktreeScriptRunBy } from "./stand-ins.ts";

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
	return worktreeScriptRunBy(new RunnerThatEnds(end)).list("/home/me/x");
}

test("list runs the script's list with --json, in the folder", async () => {
	const runner = new RunnerThatEnds(ended(0, JSON.stringify(LISTING)));

	await worktreeScriptRunBy(runner).list("/home/me/agents portal");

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

const MADE_WORKTREE = {
	folder: "/home/me/agents-portal-ui",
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
};

// A script whose list ends with the listing and whose changes end as the
// test says, with what each runner was asked.
function scriptWithChangeEnding(end: ScriptEnd) {
	const list = new RunnerThatEnds(ended(0, JSON.stringify(LISTING)));
	const change = new RunnerThatEnds(end);
	return { script: new WorktreeScript({ list, change }), list, change };
}

function answered(answer: object): ScriptEnd {
	return ended(0, JSON.stringify(answer));
}

test("each change runs its command with the name, --json and --asked, and --undo-conflict for making and bringing up to date, through the runner of changes", async () => {
	const made = { worktree: MADE_WORKTREE, steps: "none" };
	const brought = { ...made, from: "dee4f47", to: "dee4f47" };
	const removed = { removed: { name: "ui", branch: "ui", head: "dee4f47" } };
	const making = scriptWithChangeEnding(answered(made));
	const bringing = scriptWithChangeEnding(answered(brought));
	const removing = scriptWithChangeEnding(answered(removed));

	await making.script.make("/home/me/agents-portal", "ui");
	await bringing.script.bringUpToDate("/home/me/agents-portal", "ui");
	await removing.script.remove("/home/me/agents-portal", "ui");

	const folder = "/home/me/agents-portal";
	assert.deepEqual(
		[making, bringing, removing].map(({ list, change }) => [
			list.asked,
			change.asked,
		]),
		[
			[
				[],
				[
					{
						folder,
						args: ["make", "ui", "--json", "--undo-conflict", "--asked"],
					},
				],
			],
			[
				[],
				[
					{
						folder,
						args: [
							"bring-up-to-date",
							"ui",
							"--json",
							"--undo-conflict",
							"--asked",
						],
					},
				],
			],
			[[], [{ folder, args: ["remove", "ui", "--json", "--asked"] }]],
		],
	);
});

test("list runs through the runner of list, not that of changes", async () => {
	const { script, list, change } = scriptWithChangeEnding(answered({}));

	await script.list("/home/me/agents-portal");

	assert.deepEqual([list.asked.length, change.asked.length], [1, 0]);
});

test("a making is read with the worktree as list has it, its steps, the last lines of steps that failed, and the warning", async () => {
	const made = {
		worktree: MADE_WORKTREE,
		steps: "failed",
		stepsOutput: "npm ci\nnpm ERR! it failed",
		warning: "This worktree has no registration of the portal.",
	};
	const { script } = scriptWithChangeEnding(answered(made));

	assert.deepEqual(await script.make("/home/me/agents-portal", "ui"), made);
});

test("a making with steps that ran and no warning is read with neither of them", async () => {
	const made = { worktree: MADE_WORKTREE, steps: "ran" };
	const { script } = scriptWithChangeEnding(answered(made));

	assert.deepEqual(await script.make("/home/me/agents-portal", "ui"), made);
});

test("a bringing up to date is read with the commits it was at before and after", async () => {
	const brought = {
		worktree: MADE_WORKTREE,
		steps: "none",
		from: "0123abc",
		to: "dee4f47",
	};
	const { script } = scriptWithChangeEnding(answered(brought));

	assert.deepEqual(
		await script.bringUpToDate("/home/me/agents-portal", "ui"),
		brought,
	);
});

test("a removal is read with the name, the branch and the commit it was at, and the warning", async () => {
	const removed = {
		removed: { name: "ui", branch: "ui", head: "dee4f47" },
		warning: "Git could not delete all of /home/me/agents-portal-ui.",
	};
	const { script } = scriptWithChangeEnding(answered(removed));

	assert.deepEqual(
		await script.remove("/home/me/agents-portal", "ui"),
		removed,
	);
});

test("a made worktree with no branch or no commit is a failure of the script", async () => {
	for (const field of ["name", "branch", "head"]) {
		const worktree = { ...MADE_WORKTREE, [field]: null };
		const end = ended(0, JSON.stringify({ worktree, steps: "none" }), "x\n");
		const { script } = scriptWithChangeEnding(end);

		await assert.rejects(
			script.make("/home/me/agents-portal", "ui"),
			new WorktreeScriptFailedError("x"),
		);
	}
});

test("a change refused for no worktree of its name is told apart from the other refusals", async () => {
	const noSuch = scriptWithChangeEnding(
		ended(1, JSON.stringify({ refusal: "There is no worktree ui." })),
	);
	const locked = scriptWithChangeEnding(
		ended(1, JSON.stringify({ refusal: "It is locked." })),
	);

	await assert.rejects(
		noSuch.script.remove("/home/me/agents-portal", "ui"),
		new NoSuchWorktreeError("ui"),
	);
	await assert.rejects(
		locked.script.remove("/home/me/agents-portal", "ui"),
		new WorktreeScriptRefusedError("It is locked."),
	);
});

test("the line of no worktree of another name is the script's refusal as it is", async () => {
	const { script } = scriptWithChangeEnding(
		ended(1, JSON.stringify({ refusal: "There is no worktree ui." })),
	);

	await assert.rejects(
		script.bringUpToDate("/home/me/agents-portal", "web"),
		(error) =>
			error instanceof WorktreeScriptRefusedError &&
			error.message === "There is no worktree ui.",
	);
});

test("a change stopped at its limit says it was not done after it, and was stopped", async () => {
	const { script } = scriptWithChangeEnding({
		kind: "stopped",
		limit: Temporal.Duration.from({ minutes: 15 }),
	});

	await assert.rejects(script.make("/home/me/agents-portal", "ui"), {
		message: "It was not done after 15 minutes, and was stopped.",
	});
	await assert.rejects(
		script.make("/home/me/agents-portal", "ui"),
		WorktreeChangeStoppedError,
	);
});
