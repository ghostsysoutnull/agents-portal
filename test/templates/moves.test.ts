import assert from "node:assert/strict";
import {
	appendFileSync,
	chmodSync,
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { CountedPython } from "./counted-python.ts";
import { Repositories } from "./repositories.ts";
import { install, notedStateAt, statesFolder } from "./scene.ts";
import { StandInCommand } from "./stand-in-command.ts";
import { type Call, StandInPortal } from "./stand-in-portal.ts";

const NOTED_STATE = /^\d{20}-\d+\.json$/;
const NO_COMMIT = "0".repeat(40);
const GONE_STATE = `${"0".repeat(19)}1-1.json`;
const READ_ONLY = 0o444;
const UNREADABLE = 0o000;
const EXECUTABLE = 0o755;
const POLL_MS = 20;
const MANY_BRANCHES = 100;

// A stand-in portal, and the clone "work" with the commit "base" on main and
// the script installed. Its commands of git run with a python3 that counts
// the notes. Everything is gone after the test, the commands ended first.
type Scene = {
	readonly standIn: StandInPortal;
	readonly repositories: Repositories;
	readonly clone: string;
	readonly base: string;
	readonly python: CountedPython;
	readonly startCommand: (firstOnPath?: string) => StandInCommand;
};

async function sceneOfMoves(t: TestContext): Promise<Scene> {
	const standIn = await StandInPortal.start();
	const repositories = new Repositories();
	const commands: StandInCommand[] = [];
	await repositories.remote();
	const clone = await repositories.clone("work", standIn.mcpUrl());
	t.after(async () => {
		await Promise.all(commands.map((command) => command.end()));
		await repositories.send(clone);
		await standIn.stop();
		repositories.remove();
	});
	const base = await repositories.commit(clone, "AP-1: the base");
	await install(repositories, clone);
	const python = await CountedPython.make(repositories);
	const startCommand = (firstOnPath?: string) => {
		const command = StandInCommand.start(clone, python, firstOnPath);
		commands.push(command);
		return command;
	};
	return { standIn, repositories, clone, base, python, startCommand };
}

// Runs git with no hook, so that the script learns nothing of it.
async function unseen(scene: Scene, ...args: string[]): Promise<string> {
	return scene.repositories.git(
		scene.clone,
		"-c",
		"core.hooksPath=/dev/null",
		...args,
	);
}

type SentBranch = {
	readonly name: string;
	readonly remote?: string;
	readonly tip: string;
};

function fullNameOf(branch: SentBranch): string {
	return branch.remote === undefined
		? `refs/heads/${branch.name}`
		: `refs/remotes/${branch.remote}/${branch.name}`;
}

// The tip of each branch a state was sent with, by its full name.
function tipsSent(call: Call): Record<string, string> {
	const branches: SentBranch[] = call.body.branches;
	return Object.fromEntries(
		branches.map((branch) => [fullNameOf(branch), branch.tip]),
	);
}

// The states sent after install's own.
function statesAfterInstall(standIn: StandInPortal): Call[] {
	return standIn.statesPosted().slice(1);
}

function newestNotedState(clone: string): string {
	const noted = readdirSync(statesFolder(clone))
		.filter((name) => NOTED_STATE.test(name))
		.sort();
	const newest = noted.at(-1);
	if (newest === undefined) {
		throw new Error("no state is noted.");
	}
	return newest;
}

function movesFileOf(clone: string, command: StandInCommand): string {
	return join(statesFolder(clone), `moves-${command.processId()}`);
}

function filesStartingWith(clone: string, start: string): string[] {
	return readdirSync(statesFolder(clone)).filter((name) =>
		name.startsWith(start),
	);
}

// A noted state newer by name than every other, as another command notes it.
function writeNewerNotedState(scene: Scene): void {
	const newerTime = BigInt(newestNotedState(scene.clone).slice(0, 20)) + 1n;
	writeFileSync(
		join(
			statesFolder(scene.clone),
			`${String(newerTime).padStart(20, "0")}-1.json`,
		),
		JSON.stringify({ tips: { "refs/heads/main": scene.base } }),
	);
}

// The files a hook made to wait writes once it waits, and the test writes to
// let it go on.
type Pause = { readonly waiting: string; readonly goOn: string };

// Makes the clone's hook wait after the first of its checks of whether the
// file of moves is open, until the test lets it go on.
function pauseAfterFirstCheck(scene: Scene): Pause {
	const waiting = scene.repositories.path("hook-waiting");
	const goOn = scene.repositories.path("hook-goes-on");
	const hook = join(scene.clone, ".git", "hooks", "reference-transaction");
	const firstCheckEnd = "\tdone\n";
	const pause = `\t: >'${waiting}'\n\twhile [ ! -e '${goOn}' ]; do sleep 0.01; done\n`;
	writeFileSync(
		hook,
		readFileSync(hook, "utf8").replace(firstCheckEnd, firstCheckEnd + pause),
	);
	return { waiting, goOn };
}

// A git first on the PATH that fails to list the branches and does all else.
async function gitThatCannotListBranches(scene: Scene): Promise<string> {
	const { repositories } = scene;
	const found = await repositories.run(repositories.folder, [
		"sh",
		"-c",
		"command -v git",
	]);
	const folder = repositories.folderOf("failing-git");
	const git = join(folder, "git");
	writeFileSync(
		git,
		`#!/bin/sh\n[ "$1" = for-each-ref ] && exit 1\nexec '${found.stdout.trim()}' "$@"\n`,
	);
	chmodSync(git, EXECUTABLE);
	return folder;
}

// A command of git moves the branch first; the next move a test makes is
// then the command's second.
async function firstMove(scene: Scene, command: StandInCommand): Promise<void> {
	await command.move(NO_COMMIT, scene.base, "refs/heads/first");
}

test("a push of 100 branches starts note once, and the portal gets one state with every branch pushed", async (t) => {
	const scene = await sceneOfMoves(t);
	const { standIn, repositories, clone, base, python } = scene;
	const names = Array.from(
		{ length: MANY_BRANCHES },
		(_, index) => `b${String(index).padStart(3, "0")}`,
	);
	for (const name of names) {
		await unseen(scene, "branch", name);
	}

	await repositories.gitWith(
		python.extra(),
		clone,
		"push",
		"-q",
		"origin",
		"refs/heads/b*:refs/heads/b*",
	);
	await repositories.send(clone);

	assert.equal(python.starts(), 1);
	const states = statesAfterInstall(standIn);
	assert.equal(states.length, 1);
	const pushed = Object.entries(tipsSent(states[0] as Call)).filter(
		([name, tip]) => name.startsWith("refs/remotes/origin/") && tip === base,
	);
	assert.deepEqual(
		pushed.map(([name]) => name),
		names.map((name) => `refs/remotes/origin/${name}`),
	);
});

test("a later move of the same command, while its file of moves is open, starts no Python and writes nothing", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);

	const run = await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.deepEqual(run, { code: 0, output: "" });
	assert.equal(scene.python.starts(), 1);
});

test("the file of moves holds the noted state's name, then each later move as git gave it", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	const noted = newestNotedState(scene.clone);

	await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.equal(
		readFileSync(movesFileOf(scene.clone, command), "utf8"),
		`${noted}\n${NO_COMMIT} ${scene.base} refs/heads/second\n`,
	);
});

test("a noted state holds each branch's tip by its full name, the branch checked out, and git's command", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();

	await firstMove(scene, command);

	const noted = join(statesFolder(scene.clone), newestNotedState(scene.clone));
	assert.deepEqual(JSON.parse(readFileSync(noted, "utf8")), {
		tips: { "refs/heads/first": scene.base, "refs/heads/main": scene.base },
		head: "refs/heads/main",
		command: command.processId(),
	});
});

test("once a state is noted, its mark of noting is gone", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();

	await firstMove(scene, command);

	assert.deepEqual(filesStartingWith(scene.clone, "noting-"), []);
});

test("with HEAD detached, a noted state has no head", async (t) => {
	const scene = await sceneOfMoves(t);
	await unseen(scene, "checkout", "-q", "--detach");
	const command = scene.startCommand();

	await firstMove(scene, command);

	const noted = join(statesFolder(scene.clone), newestNotedState(scene.clone));
	assert.equal(JSON.parse(readFileSync(noted, "utf8")).head, undefined);
});

test("a branch a later move adds is in the state", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);

	await command.move(NO_COMMIT, scene.base, "refs/remotes/origin/added");
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.deepEqual(tipsSent(statesAfterInstall(scene.standIn)[0] as Call), {
		"refs/heads/first": scene.base,
		"refs/heads/main": scene.base,
		"refs/remotes/origin/added": scene.base,
	});
});

test("a branch a later move sets has its new tip in the state", async (t) => {
	const scene = await sceneOfMoves(t);
	await unseen(scene, "branch", "topic");
	const later = await unseen(
		scene,
		"commit-tree",
		"HEAD^{tree}",
		"-p",
		"HEAD",
		"-m",
		"AP-1: later",
	);
	const command = scene.startCommand();
	await firstMove(scene, command);

	await command.move(scene.base, later, "refs/heads/topic");
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.equal(
		tipsSent(statesAfterInstall(scene.standIn)[0] as Call)["refs/heads/topic"],
		later,
	);
});

test("a branch a later move deletes is not in the state", async (t) => {
	const scene = await sceneOfMoves(t);
	await unseen(scene, "branch", "gone");
	const command = scene.startCommand();
	await firstMove(scene, command);

	await command.move(scene.base, NO_COMMIT, "refs/heads/gone");
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.equal(scene.python.starts(), 1);
	assert.deepEqual(tipsSent(statesAfterInstall(scene.standIn)[0] as Call), {
		"refs/heads/first": scene.base,
		"refs/heads/main": scene.base,
	});
});

test("a branch a later move makes a pointer to another name is not in the state", async (t) => {
	const scene = await sceneOfMoves(t);
	await unseen(scene, "branch", "alias");
	const command = scene.startCommand();
	await firstMove(scene, command);

	await command.move(scene.base, "ref:refs/heads/main", "refs/heads/alias");
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.equal(scene.python.starts(), 1);
	assert.deepEqual(tipsSent(statesAfterInstall(scene.standIn)[0] as Call), {
		"refs/heads/first": scene.base,
		"refs/heads/main": scene.base,
	});
});

test("a line of moves that is not three parts separated by single spaces, or names no branch, is left out", async (t) => {
	const scene = await sceneOfMoves(t);
	const { base } = scene;
	const command = scene.startCommand();
	await firstMove(scene, command);

	appendFileSync(
		movesFileOf(scene.clone, command),
		[
			`${base}  refs/heads/main`,
			`${NO_COMMIT} ${base} refs/heads/extra more`,
			`${NO_COMMIT} ${base}`,
			`${NO_COMMIT} ${base} refs/tags/v1`,
			`${NO_COMMIT} ${base} HEAD`,
			"",
		].join("\n"),
	);
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.deepEqual(tipsSent(statesAfterInstall(scene.standIn)[0] as Call), {
		"refs/heads/first": base,
		"refs/heads/main": base,
	});
});

test("the branches of a state are in order: the one checked out, the clone's by name, then the remotes'", async (t) => {
	const scene = await sceneOfMoves(t);
	await unseen(scene, "checkout", "-q", "-b", "topic");
	await unseen(scene, "branch", "alpha");
	const command = scene.startCommand();
	await command.move(NO_COMMIT, scene.base, "refs/remotes/origin/a");

	await command.move(NO_COMMIT, scene.base, "refs/heads/zeta");
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.deepEqual(
		Object.keys(tipsSent(statesAfterInstall(scene.standIn)[0] as Call)),
		[
			"refs/heads/topic",
			"refs/heads/alpha",
			"refs/heads/main",
			"refs/heads/zeta",
			"refs/remotes/origin/a",
		],
	);
});

test("a file of moves whose state is no longer the newest makes the hook start note", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	writeNewerNotedState(scene);

	await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.equal(scene.python.starts(), 2);
});

test("a file of moves while a state is being noted makes the hook start note", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	writeFileSync(join(statesFolder(scene.clone), `noting-${process.pid}`), "");

	await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.equal(scene.python.starts(), 2);
});

test("a file of moves whose first line names a state that is gone makes the hook start note", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	writeFileSync(movesFileOf(scene.clone, command), `${GONE_STATE}\n`);

	await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.equal(scene.python.starts(), 2);
});

test("a move that cannot be added to the file makes the hook start note, and it still writes nothing", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	chmodSync(movesFileOf(scene.clone, command), READ_ONLY);

	const run = await command.move(NO_COMMIT, scene.base, "refs/heads/second");

	assert.deepEqual(run, { code: 0, output: "" });
	assert.equal(scene.python.starts(), 2);
});

test("a state another command notes while a push moves branches closes its file: the states go out in order, with nothing moved back", async (t) => {
	const scene = await sceneOfMoves(t);
	const { repositories, clone, base } = scene;
	const push = scene.startCommand();
	await push.move(NO_COMMIT, base, "refs/remotes/origin/b1");
	await push.move(NO_COMMIT, base, "refs/remotes/origin/b2");

	const meanwhile = await repositories.commit(clone, "AP-1: meanwhile");
	await push.move(NO_COMMIT, base, "refs/remotes/origin/b3");
	await push.end();
	await repositories.send(clone);

	assert.deepEqual(statesAfterInstall(scene.standIn).map(tipsSent), [
		{ "refs/heads/main": base, "refs/remotes/origin/b1": base },
		{
			"refs/heads/main": meanwhile,
			"refs/remotes/origin/b1": base,
			"refs/remotes/origin/b2": base,
		},
		{
			"refs/heads/main": meanwhile,
			"refs/remotes/origin/b1": base,
			"refs/remotes/origin/b2": base,
			"refs/remotes/origin/b3": base,
		},
	]);
});

test("once its state is sent, a command's file of moves is gone", async (t) => {
	const { repositories, clone } = await sceneOfMoves(t);

	await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);

	assert.deepEqual(filesStartingWith(clone, "moves-"), []);
});

test("with the portal down, a command's file of moves goes with the noted states", async (t) => {
	const { standIn, repositories, clone } = await sceneOfMoves(t);
	await standIn.stop();

	await repositories.commit(clone, "AP-1: while the portal is down");
	await repositories.send(clone);

	assert.deepEqual(filesStartingWith(clone, "moves-"), []);
});

test("a file of moves left behind, which names no noted state, is removed by send", async (t) => {
	const { repositories, clone } = await sceneOfMoves(t);
	writeFileSync(join(statesFolder(clone), "moves-1"), `${GONE_STATE}\n`);

	await repositories.send(clone);

	assert.deepEqual(filesStartingWith(clone, "moves-"), []);
});

test("send removes a mark of noting whose process has ended, and keeps one whose process lives", async (t) => {
	const { repositories, clone } = await sceneOfMoves(t);
	const ended = await repositories.run(clone, ["sh", "-c", "echo $$"]);
	const living = `noting-${process.pid}`;
	writeFileSync(join(statesFolder(clone), `noting-${ended.stdout.trim()}`), "");
	writeFileSync(join(statesFolder(clone), living), "");

	await repositories.send(clone);

	assert.deepEqual(filesStartingWith(clone, "noting-"), [living]);
});

test("a noted state from an older copy of the script, with its branches, is sent as it is", async (t) => {
	const { standIn, repositories, clone, base } = await sceneOfMoves(t);
	const branches = [
		{ name: "main", tip: base },
		{ name: "old", remote: "origin", tip: base },
	];
	writeFileSync(notedStateAt(clone, 1), JSON.stringify({ branches }));

	await repositories.send(clone);

	assert.deepEqual(statesAfterInstall(standIn)[0]?.body.branches, branches);
	assert.equal(existsSync(notedStateAt(clone, 1)), false);
});

test("a hook run with several lines adds the move of each branch, and leaves out HEAD and a tag", async (t) => {
	const scene = await sceneOfMoves(t);
	const { base } = scene;
	const command = scene.startCommand();
	await firstMove(scene, command);
	const noted = newestNotedState(scene.clone);

	await command.change([
		[NO_COMMIT, base, "refs/heads/second"],
		[base, base, "HEAD"],
		[NO_COMMIT, base, "refs/tags/v1"],
		[NO_COMMIT, base, "refs/remotes/origin/third"],
	]);

	assert.equal(
		readFileSync(movesFileOf(scene.clone, command), "utf8"),
		[
			noted,
			`${NO_COMMIT} ${base} refs/heads/second`,
			`${NO_COMMIT} ${base} refs/remotes/origin/third`,
			"",
		].join("\n"),
	);
});

test("a last line of moves with no line break at its end is left out, as a hook may still be writing it", async (t) => {
	const scene = await sceneOfMoves(t);
	const { base } = scene;
	const command = scene.startCommand();
	await firstMove(scene, command);

	appendFileSync(
		movesFileOf(scene.clone, command),
		`${NO_COMMIT} ${base} refs/heads/whole\n${NO_COMMIT} ${base} refs/heads/half`,
	);
	await command.end();
	await scene.repositories.send(scene.clone);

	assert.deepEqual(tipsSent(statesAfterInstall(scene.standIn)[0] as Call), {
		"refs/heads/first": base,
		"refs/heads/main": base,
		"refs/heads/whole": base,
	});
});

test("a file of moves that is there and cannot be read: its noted state is removed, not sent", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	chmodSync(movesFileOf(scene.clone, command), UNREADABLE);

	await command.end();
	await scene.repositories.send(scene.clone);

	assert.deepEqual(statesAfterInstall(scene.standIn), []);
	assert.deepEqual(
		readdirSync(statesFolder(scene.clone)).filter((name) =>
			NOTED_STATE.test(name),
		),
		[],
	);
});

test("when the noting fails, its mark of noting is removed", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand(await gitThatCannotListBranches(scene));

	await firstMove(scene, command);

	assert.equal(scene.python.starts(), 1);
	assert.deepEqual(filesStartingWith(scene.clone, "noting-"), []);
});

test("a note that read the branches before a move and writes its state while the hook looks at the file still closes it", async (t) => {
	const scene = await sceneOfMoves(t);
	const command = scene.startCommand();
	await firstMove(scene, command);
	const mark = join(statesFolder(scene.clone), `noting-${process.pid}`);
	writeFileSync(mark, "");
	const pause = pauseAfterFirstCheck(scene);

	let hasRun = false;
	const run = command
		.move(NO_COMMIT, scene.base, "refs/heads/second")
		.finally(() => {
			hasRun = true;
		});
	while (!hasRun && !existsSync(pause.waiting)) {
		await sleep(POLL_MS);
	}
	writeNewerNotedState(scene);
	rmSync(mark);
	writeFileSync(pause.goOn, "");
	await run;

	assert.equal(scene.python.starts(), 2);
});
