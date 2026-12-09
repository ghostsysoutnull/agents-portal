import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Repositories, writeRegistration } from "./repositories.ts";
import {
	commitOf,
	install,
	installedScene,
	sceneWithPortal,
	statesFolder,
	untilExists,
	untilLastError,
} from "./scene.ts";
import { freePort, mcpUrl } from "./served-portal.ts";
import {
	type Reply,
	StandInPortal,
	takeEveryState,
} from "./stand-in-portal.ts";

const EXECUTABLE_BY_OWNER = 0o100;
// Time enough for an install that noted before it waited to have noted.
const ROOM_TO_NOTE_MS = 500;

test("install in a clone brings every commit a branch has, and those of a remote's branch arrive pushed", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	const pushed = await repositories.commit(clone, "AP-1: pushed");
	await repositories.git(clone, "push", "-q", "origin", "main");
	const notPushed = await repositories.commit(clone, "AP-1: not pushed");

	const run = await repositories.script(clone, "install");

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the portal has 2 commits of this repository.\n",
		stderr: "",
	});
	assert.equal((await commitOf(portal, pushed)).state, "pushed");
	assert.equal((await commitOf(portal, notPushed)).state, "not-pushed");
	const arrived = (await portal.events("commit-recorded")).map(
		(event) => event.details.arrivedPushed,
	);
	assert.deepEqual(arrived, [true, undefined]);
});

test("the commits brought in at install get the branch that is checked out, before others by name", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	const commit = await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "branch", "alpha");

	await install(repositories, clone);

	assert.deepEqual((await commitOf(portal, commit)).branch, { name: "main" });
});

test("install writes the hook, a copy of the script and the registration with the portal's api", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl());

	await install(repositories, clone);

	const hooks = join(clone, ".git", "hooks");
	const hook = readFileSync(join(hooks, "reference-transaction"), "utf8");
	assert.equal(hook.split("\n")[1], "# agents-portal repository hook");
	assert.ok(
		statSync(join(hooks, "reference-transaction")).mode & EXECUTABLE_BY_OWNER,
	);
	assert.ok(readdirSync(hooks).includes("agents-portal-repository.py"));
	const registration = readFileSync(
		join(clone, ".git", "agents-portal-states", "registration.json"),
		"utf8",
	);
	assert.deepEqual(JSON.parse(registration), {
		project: "AP",
		api: `http://127.0.0.1:${portal.port}/api`,
	});
});

test("install in an empty clone, then the first commit reaches the portal", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl());

	const run = await repositories.script(clone, "install");
	const commit = await repositories.commit(clone, "AP-1: the first");
	await repositories.send(clone);

	assert.equal(
		run.stdout,
		"OK: the portal has 0 commits of this repository.\n",
	);
	assert.equal((await commitOf(portal, commit)).state, "not-pushed");
});

test("install from inside a worktree, and again from the clone, works with one hook", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	await repositories.commit(clone, "AP-1: a change");
	const worktree = repositories.path("worktree");
	await repositories.git(
		clone,
		"worktree",
		"add",
		"-q",
		"-b",
		"side",
		worktree,
	);
	writeRegistration(worktree, portal.mcpUrl());

	const fromWorktree = await repositories.script(worktree, "install");
	const fromClone = await repositories.script(clone, "install");

	assert.equal(fromWorktree.code, 0, fromWorktree.stderr);
	assert.equal(fromClone.code, 0, fromClone.stderr);
	assert.deepEqual(hooksNamed(repositories), [
		join(clone, ".git", "hooks", "reference-transaction"),
	]);
});

test("install run again writes the registration anew, for another project", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl());
	await install(repositories, clone);
	writeRegistration(clone, portal.mcpUrl("XY"));

	await repositories.script(clone, "install");

	const registration = readFileSync(
		join(clone, ".git", "agents-portal-states", "registration.json"),
		"utf8",
	);
	assert.equal(JSON.parse(registration).project, "XY");
});

test("install says so when the portal does not answer", async (t) => {
	const repositories = new Repositories();
	t.after(() => repositories.remove());
	const clone = await repositories.emptyClone(
		"work",
		mcpUrl(await freePort(), "AP"),
	);

	const run = await repositories.script(clone, "install");

	assert.deepEqual(run, {
		code: 0,
		stdout:
			"Installed. The portal did not answer: the commits are sent when a branch next moves.\n",
		stderr: "",
	});
});

test("install says what the portal refused, for a project it does not have", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl("ZZ"));

	const run = await repositories.script(clone, "install");

	assert.equal(run.code, 0);
	assert.match(
		run.stdout,
		/^Installed\. The portal refused the commits: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ The portal answered 404: .*ZZ.*\n$/,
	);
});

// Every reference-transaction hook under the test's folder.
function hooksNamed(repositories: Repositories): string[] {
	return readdirSync(repositories.folder, { recursive: true })
		.map(String)
		.filter((path) => path.endsWith("reference-transaction"))
		.map((path) => repositories.path(path));
}

test("install run from the copy in the hooks folder works", async (t) => {
	const { repositories, clone } = await installedScene(t);
	const copy = join(clone, ".git", "hooks", "agents-portal-repository.py");

	const run = await repositories.run(clone, ["python3", copy, "install"]);

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the portal has 0 commits of this repository.\n",
		stderr: "",
	});
});

// An empty clone installed against a stand-in that answers states so.
async function installAgainstStandIn(
	t: TestContext,
	answerState: (call: { method: string }) => Reply,
	extra: Record<string, string> = {},
) {
	const standIn = await StandInPortal.start((call) =>
		call.method === "POST" ? answerState(call) : takeEveryState(call),
	);
	const repositories = new Repositories();
	t.after(async () => {
		await standIn.stop();
		repositories.remove();
	});
	const clone = await repositories.emptyClone("work", standIn.mcpUrl());
	const run = await repositories.script(clone, "install", extra);
	return { run, standIn };
}

test("install against a portal that does not answer waits for the limit once", async (t) => {
	const started = performance.now();

	const { run } = await installAgainstStandIn(t, () => "never", {
		PORTAL_SCRIPT_TIMEOUT: "2",
	});

	assert.ok(performance.now() - started < 3500);
	assert.equal(
		run.stdout,
		"Installed. The portal did not answer: the commits are sent when a branch next moves.\n",
	);
});

for (const refused of [409, 400]) {
	test(`install says the portal refused the commits when the state is answered ${refused}`, async (t) => {
		const { run } = await installAgainstStandIn(t, () => ({
			status: refused,
			body: { refusal: "Refused by the stand-in." },
		}));

		assert.match(
			run.stdout,
			new RegExp(
				`^Installed\\. The portal refused the commits: \\S+ The portal answered ${refused}: Refused by the stand-in\\.\\n$`,
			),
		);
	});
}

test("install against a portal that breaks the connection makes one try, whatever the waits", async (t) => {
	const { run, standIn } = await installAgainstStandIn(t, () => "break", {
		PORTAL_SCRIPT_WAITS: "10",
	});

	assert.equal(standIn.statesPosted().length, 1);
	assert.equal(
		run.stdout,
		"Installed. The portal did not answer: the commits are sent when a branch next moves.\n",
	);
});

// Leaves the test 3 seconds to give the clone another address between two
// tries of send.
const WAIT_TO_MOVE_MS = 3000;

// A stand-in that takes every state and answers the commits it was sent.
function standInCountingCommits(): Promise<StandInPortal> {
	const commitsSent = new Set<string>();
	return StandInPortal.start((call) => {
		for (const commit of call.body?.commits ?? []) {
			commitsSent.add(commit.id);
		}
		if (call.path.endsWith("/commits")) {
			const commits = [...commitsSent].map((id) => ({ id }));
			return { status: 200, body: { commits } };
		}
		return takeEveryState(call);
	});
}

test("install with another address, while a send waits on a portal that is down, says its line after that send's next try", async (t) => {
	let isOldDown = false;
	const old = await StandInPortal.start((call) =>
		isOldDown ? "break" : takeEveryState(call),
	);
	const moved = await standInCountingCommits();
	const repositories = new Repositories();
	t.after(async () => {
		await old.stop();
		await moved.stop();
		repositories.remove();
	});
	const clone = await repositories.emptyClone("work", old.mcpUrl());
	await install(repositories, clone);
	isOldDown = true;
	const callsToOldBefore = old.calls.length;
	await repositories.commit(clone, "AP-1: while down", {
		PORTAL_SCRIPT_WAITS: String(WAIT_TO_MOVE_MS / 1000),
	});
	await untilLastError(clone);
	writeRegistration(clone, moved.mcpUrl());

	const run = await repositories.script(clone, "install");

	const [firstTry] = old.calls.slice(callsToOldBefore);
	assert.equal(old.calls.length - callsToOldBefore, 1);
	assert.ok((moved.calls[0]?.at ?? 0) - (firstTry?.at ?? 0) >= WAIT_TO_MOVE_MS);
	assert.deepEqual(
		moved.calls.map((call) => `${call.method} ${call.path}`),
		[
			"GET /api/projects/AP/repository",
			"POST /api/projects/AP/repository",
			"GET /api/projects/AP/repository",
			"POST /api/projects/AP/repository",
			"GET /api/projects/AP/commits",
		],
	);
	assert.equal(
		run.stdout,
		"OK: the portal has 1 commits of this repository.\n",
	);
});

// Stands in for a send of an older copy of the script at work: it holds send's
// lock until the test lets go, then drops every noted state, as such a send
// drops a state of the new form, which it cannot read.
async function olderSendAtWork(states: string): Promise<() => void> {
	mkdirSync(states, { recursive: true });
	const holder = spawn("python3", [
		"-c",
		[
			"import fcntl, pathlib, re, sys",
			"states = pathlib.Path(sys.argv[1])",
			"lock = open(states / 'lock', 'a')",
			"fcntl.flock(lock, fcntl.LOCK_EX)",
			"print('held', flush=True)",
			"sys.stdin.readline()",
			"[path.unlink() for path in states.iterdir() if re.fullmatch(r'\\d{20}-\\d+\\.json', path.name)]",
		].join("\n"),
		states,
	]);
	await new Promise((held) => holder.stdout.once("data", held));
	return () => holder.stdin.end("go\n");
}

test("install waits for a send still at work before it notes its state", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	await repositories.commit(clone, "AP-1: before install");
	const letGo = await olderSendAtWork(statesFolder(clone));

	const installing = repositories.script(clone, "install");
	await untilExists(join(statesFolder(clone), "registration.json"));
	await sleep(ROOM_TO_NOTE_MS);
	letGo();
	const run = await installing;

	assert.equal(
		run.stdout,
		"OK: the portal has 1 commits of this repository.\n",
	);
});
