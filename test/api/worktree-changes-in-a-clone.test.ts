import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { RunningScripts } from "../../src/worktrees/running-scripts.ts";
import { scriptEnvironmentOf } from "../../src/worktrees/script-environment.ts";
import { ScriptRunner } from "../../src/worktrees/script-runner.ts";
import {
	WORKTREE_SCRIPT,
	WorktreeClones,
} from "../templates/worktree-clones.ts";
import {
	TEST_STOP_GRACE,
	worktreeScriptRunBy,
} from "../worktrees/stand-ins.ts";
import { type Answer, Portal, worktreeEventsOf } from "./portal.ts";

// The few cases that run the portal's own copy of the script in a scratch
// clone; the others stand in for it.

// A portal with the project AP, whose clone with no remote, on main and
// with main named its main branch, is made known.
async function scene(t: TestContext, portal = new Portal()) {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/clone", { folder: clone });
	return { portal, clones, clone };
}

async function listedFolders(portal: Portal): Promise<string[]> {
	const { body } = await portal.get("/projects/AP/worktrees");
	return body.worktrees.map(({ folder }: { folder: string }) => folder);
}

async function shortHead(
	clones: WorktreeClones,
	folder: string,
): Promise<string> {
	return (await clones.git(folder, "rev-parse", "--short=7", "HEAD")).trim();
}

test("the page makes a worktree beside the main folder on its branch, answers it as GET has it, and records its making", async (t) => {
	const { portal, clones, clone } = await scene(t);

	const { status, body } = await portal.post("/projects/AP/worktrees", {
		name: "ui",
		where: "page",
	});

	const ui = `${clone}-ui`;
	const head = await shortHead(clones, ui);
	assert.deepEqual(
		[status, body.worktree.folder, body.worktree.branch, body.worktree.head],
		[200, ui, "ui", head],
	);
	assert.deepEqual(
		[body.steps, body.worktree.startCommand, body.worktree.sessions],
		["none", `cd ${ui} && claude`, []],
	);
	assert.deepEqual(await listedFolders(portal), [clone, ui]);
	assert.deepEqual(await worktreeEventsOf(portal), [
		{
			kind: "worktree-made",
			details: {
				name: "ui",
				branch: "ui",
				folder: ui,
				head,
				steps: "none",
				where: "page",
			},
			actor: { kind: "api" },
		},
	]);
});

test("a worktree behind the main branch is brought up to date onto it, from its commit to the new one", async (t) => {
	const { portal, clones, clone } = await scene(t);
	const ui = await clones.worktree(clone, "ui");
	await clones.commitFile(ui, "ui.txt", "ui");
	const from = await shortHead(clones, ui);
	await clones.commitFile(clone, "main.txt", "main");

	const answer: Answer = await portal.post(
		"/projects/AP/worktrees/ui/bring-up-to-date",
		{},
	);

	const to = await shortHead(clones, ui);
	assert.notEqual(from, to);
	assert.deepEqual(
		[
			answer.status,
			answer.body.from,
			answer.body.to,
			answer.body.worktree.behind,
		],
		[200, from, to, 0],
	);
	assert.deepEqual((await worktreeEventsOf(portal))[0]?.details, {
		name: "ui",
		branch: "ui",
		from,
		to,
		steps: "none",
	});
});

test("a worktree is removed with its branch, and its removal recorded", async (t) => {
	const { portal, clones, clone } = await scene(t);
	const ui = await clones.worktree(clone, "ui");
	const head = await shortHead(clones, ui);

	const answer = await portal.post("/projects/AP/worktrees/ui/remove", {
		session: undefined,
	});

	assert.deepEqual(answer, {
		status: 200,
		body: { removed: { name: "ui", branch: "ui", head } },
	});
	assert.deepEqual(await listedFolders(portal), [clone]);
	assert.equal(await clones.git(clone, "branch", "--list", "ui"), "");
	assert.deepEqual(
		(await worktreeEventsOf(portal))[0]?.kind,
		"worktree-removed",
	);
});

test("the script's line of no worktree of the name is answered with 404, and the clone is left as it was", async (t) => {
	const { portal, clones, clone } = await scene(t);
	const before = await clones.stateOf(clone);

	const answer = await portal.post("/projects/AP/worktrees/web/remove", {});

	assert.deepEqual(answer, {
		status: 404,
		body: { refusal: "There is no worktree web." },
	});
	assert.equal(await clones.stateOf(clone), before);
});

test("once the portal is stopping, every call that would run the script is refused with 409, and the clone is left as it was", async (t) => {
	const runningScripts = new RunningScripts(TEST_STOP_GRACE);
	const runner = new ScriptRunner({
		script: WORKTREE_SCRIPT,
		limit: Temporal.Duration.from({ seconds: 20 }),
		environment: scriptEnvironmentOf(process.env),
		runningScripts,
	});
	const stopping = new Portal(undefined, {
		worktreeScript: worktreeScriptRunBy(runner),
	});
	const { portal, clones, clone } = await scene(t, stopping);
	await clones.worktree(clone, "ui");
	const before = await clones.stateOf(clone);
	await runningScripts.stopAll();

	const answers = [
		await portal.get("/projects/AP/worktrees"),
		await portal.post("/projects/AP/clone", { folder: clone }),
		await portal.post("/projects/AP/worktrees", { name: "web" }),
		await portal.post("/projects/AP/worktrees/ui/bring-up-to-date", {}),
		await portal.post("/projects/AP/worktrees/ui/remove", {}),
	];

	assert.deepEqual(
		answers.map(({ status, body }) => [status, body.refusal]),
		Array(5).fill([409, "The portal is stopping."]),
	);
	assert.equal(await clones.stateOf(clone), before);
});
