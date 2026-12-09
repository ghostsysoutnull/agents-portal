import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { commitOf, installedScene, writeNotedState } from "./scene.ts";

const NOTED_STATE = /^\d{20}-\d+\.json$/;

test("the hook starts nothing for a word other than committed", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const tip = await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);
	const statesBefore = portal.statesPosted();

	const hook = join(clone, ".git", "hooks", "reference-transaction");
	await repositories.run(clone, [
		"sh",
		"-c",
		`printf '%s %s refs/heads/main\\n' ${tip} ${tip} | ${hook} prepared`,
	]);
	await repositories.send(clone);

	assert.equal(portal.statesPosted(), statesBefore);
});

test("note does nothing when the registration is not there", async (t) => {
	const { repositories, clone } = await installedScene(t);
	const states = join(clone, ".git", "agents-portal-states");
	rmSync(join(states, "registration.json"));

	await repositories.commit(clone, "AP-1: a change");

	assert.deepEqual(
		readdirSync(states).filter((name) => NOTED_STATE.test(name)),
		[],
	);
});

test("note does nothing when the clone has become shallow", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: one");
	await repositories.commit(clone, "AP-1: two");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.send(clone);
	await repositories.git(
		clone,
		"fetch",
		"-q",
		"--depth",
		"1",
		"origin",
		"main",
	);
	await repositories.send(clone);
	const statesBefore = portal.statesPosted();

	await repositories.commit(clone, "AP-1: in a shallow clone");
	await repositories.send(clone);

	assert.equal(portal.statesPosted(), statesBefore);
});

test("a remote's branch of no remote git knows is split at its first /", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const tip = await repositories.commit(clone, "AP-1: a change");

	await repositories.git(
		clone,
		"update-ref",
		"refs/remotes/gone/team/main",
		tip,
	);
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.ok(
		branches.some(
			(branch: { name: string; remote?: string }) =>
				branch.remote === "gone" && branch.name === "team/main",
		),
	);
});

// Holds the lock of a file as the script takes it, until the test lets go.
async function holdLock(file: string): Promise<() => void> {
	const holder = spawn("python3", [
		"-c",
		"import fcntl, sys, time\nf = open(sys.argv[1], 'a')\nfcntl.flock(f, fcntl.LOCK_EX)\nprint('held', flush=True)\ntime.sleep(60)",
		file,
	]);
	await new Promise((held) => holder.stdout.once("data", held));
	return () => holder.kill();
}

test("note waits for note-lock 2 seconds at most, then notes without it", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const letGo = await holdLock(
		join(clone, ".git", "agents-portal-states", "note-lock"),
	);
	t.after(letGo);
	const started = performance.now();

	const run = await repositories.run(clone, [
		"git",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"AP-1: while the lock is held",
	]);
	const elapsed = performance.now() - started;
	letGo();
	const commit = await repositories.git(clone, "rev-parse", "HEAD");
	await repositories.send(clone);

	assert.equal(run.code, 0);
	assert.ok(elapsed >= 1900, `the commit ended after ${elapsed} ms`);
	assert.ok(elapsed < 3500, `the commit ended after ${elapsed} ms`);
	assert.ok(await commitOf(portal, commit));
});

test("a noted state's name never sorts before one already noted, though its time is to come", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const before = await repositories.commit(clone, "AP-1: before");
	await repositories.send(clone);
	writeFileSync(
		join(clone, ".git", "agents-portal-states", `09${"0".repeat(18)}-1.json`),
		JSON.stringify({ tips: { "refs/heads/main": before } }),
	);

	const after = await repositories.commit(clone, "AP-1: after");
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(branches, [{ name: "main", tip: after }]);
});

test("a remote's branch is split by the remotes git has when the state is sent, not when it was noted", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const tip = await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);
	writeNotedState(clone, 1, { "refs/remotes/team/a/main": tip });

	const remote = repositories.path("remote.git");
	await repositories.git(clone, "config", "remote.team/a.url", remote);
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(branches, [{ name: "main", remote: "team/a", tip }]);
});
