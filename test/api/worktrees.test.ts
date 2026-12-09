import assert from "node:assert/strict";
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type TestContext, test } from "node:test";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";
import {
	WORKTREE_SCRIPT,
	WorktreeClones,
} from "../templates/worktree-clones.ts";
import { type StandIn, standInRunner } from "../worktrees/stand-ins.ts";
import {
	type Answer,
	eventKinds,
	handoffSections,
	Portal,
	type PortalOptions,
	task,
} from "./portal.ts";

const COMMAND = `python3 ${WORKTREE_SCRIPT} install`;
const SILENCE_LIMIT_MINUTES = 30;
const LONG_LIMIT_MS = 10_000;
const SHORT_LIMIT_MS = 300;

// A portal with the projects AP and XY, and scratch clones for the test.
async function scene(t: TestContext, options: PortalOptions = {}) {
	const portal = new Portal(undefined, options);
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	return { portal, clones: new WorktreeClones(t) };
}

// The same, with a clone with no remote, its main branch named main and its
// worktree ui, the clone made known to AP.
async function sceneWithUi(t: TestContext, cloneName?: string) {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote(cloneName);
	await clones.nameMainBranch(clone, "main");
	const ui = await clones.worktree(clone, "ui");
	await portal.post("/projects/AP/clone", { folder: clone });
	return { portal, clones, clone, ui };
}

// A runner that keeps what it was asked, and ends each run as a refusal.
class RunnerThatRefuses implements ScriptRunning {
	readonly asked: string[] = [];

	async run(folder: string): Promise<ScriptEnd> {
		this.asked.push(folder);
		const refusal = JSON.stringify({ refusal: "Refused by the runner." });
		return { kind: "ended", code: 1, output: refusal, errorOutput: "" };
	}
}

function worktreesOf(portal: Portal, project = "AP"): Promise<Answer> {
	return portal.get(`/projects/${project}/worktrees`);
}

// The worktree of that folder, as the address answers it.
async function worktreeAt(portal: Portal, folder: string) {
	const { body } = await worktreesOf(portal);
	const found = body.worktrees.find(
		(worktree: { folder: string }) => worktree.folder === folder,
	);
	assert.ok(found, `the answer has ${folder}`);
	return found;
}

// A session of the project that took the lead in the folder: its number.
async function leadIn(
	portal: Portal,
	folder: string,
	project = "AP",
): Promise<number> {
	const { body } = await portal.post(`/projects/${project}/lead`, {
		agent: "Claude Code",
		folder,
	});
	return body.session;
}

// A new task of AP, claimed by the session under the name.
async function claimNewTask(
	portal: Portal,
	{ session, name }: { session: number; name: string },
): Promise<string> {
	const { body } = await portal.post("/projects/AP/items", task(name));
	await portal.post(`/projects/AP/items/${body.item.id}/claim`, {
		session,
		sessionName: name,
	});
	return body.item.id;
}

// A clone made known to AP by a portal with the real script, read by a
// second portal over the same record whose script is the stand-in.
async function sceneReadByStandIn(
	t: TestContext,
	standIn: StandIn,
	limitMs: number,
) {
	const database = new DatabaseSync(":memory:");
	const first = new Portal(database);
	await first.post("/projects", { key: "AP", name: "Agents Portal" });
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await first.post("/projects/AP/clone", { folder: clone });
	const runner = standInRunner(standIn, limitMs);
	const portal = new Portal(database, {
		worktreeScript: new WorktreeScript(runner),
	});
	return { portal, clone };
}

test("no clone known is answered with the record's time, the command and a clone of null, and no worktrees", async (t) => {
	const { portal } = await scene(t);
	portal.atMinute(3);

	const answer = await worktreesOf(portal);

	assert.deepEqual(answer, {
		status: 200,
		body: { asOf: "2026-12-04T12:03:00Z", command: COMMAND, clone: null },
	});
});

test("the command names the portal's own copy of the script, quoted as the shell needs it", async (t) => {
	const { portal } = await scene(t, { folder: "/home/me/bob's portal" });

	const { body } = await worktreesOf(portal);

	assert.equal(
		body.command,
		"python3 '/home/me/bob'\\''s portal/templates/worktree-script.py' install",
	);
});

test("a clone is answered as list has it, with the command", async (t) => {
	const { portal, clone } = await sceneWithUi(t);

	const { body } = await worktreesOf(portal);

	assert.deepEqual(
		[body.command, body.clone],
		[
			COMMAND,
			{ folder: clone, mainBranch: "main", lastFetch: null, changing: false },
		],
	);
});

test("each worktree is answered with every field of list, and the sessions, the last time one worked, whether it can be removed and its start command", async (t) => {
	const { portal, clone, ui } = await sceneWithUi(t);
	const { body } = await worktreesOf(portal);
	const head = (await worktreeAt(portal, clone)).head;

	assert.deepEqual(body.worktrees, [
		{
			folder: clone,
			name: null,
			main: true,
			gone: false,
			branch: "main",
			head,
			behind: 0,
			notPushed: 1,
			notCommitted: 0,
			ignored: [],
			ignoredCount: 0,
			upToDateRefusal: "The main folder is not changed.",
			removeRefusal: "The main folder is not changed.",
			sessions: [],
			lastWorked: null,
			canBeRemoved: false,
			startCommand: `cd ${clone} && claude`,
		},
		{
			folder: ui,
			name: "ui",
			main: false,
			gone: false,
			branch: "ui",
			head,
			behind: 0,
			notPushed: 1,
			notCommitted: 0,
			ignored: [],
			ignoredCount: 0,
			upToDateRefusal: null,
			removeRefusal: null,
			sessions: [],
			lastWorked: null,
			canBeRemoved: true,
			startCommand: `cd ${ui} && claude`,
		},
	]);
});

test("a worktree that cannot be removed is answered so, with the script's line", async (t) => {
	const { portal, clones, ui } = await sceneWithUi(t);
	await clones.commitFile(ui, "ui.txt", "ui");

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(
		[worktree.removeRefusal, worktree.canBeRemoved],
		["1 commit of ui is not pushed.", false],
	);
});

test("a live session that works in a worktree is answered with its number, its name and the work item it holds", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	const session = await leadIn(portal, ui);
	const item = await claimNewTask(portal, { session, name: "ui work" });

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(worktree.sessions, [
		{
			number: session,
			name: "ui work",
			item: { id: item, kind: "task", title: "ui work" },
		},
	]);
});

test("a live session with no name that holds nothing is answered with its number alone", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	const session = await leadIn(portal, ui);

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(worktree.sessions, [{ number: session }]);
});

test("a live session at work refuses both, in place of the script's lines, and the worktree has no start command", async (t) => {
	const { portal, clone, ui } = await sceneWithUi(t);
	const session = await leadIn(portal, ui);
	await claimNewTask(portal, { session, name: "ui work" });
	await leadIn(portal, clone);

	const worktrees = [
		await worktreeAt(portal, ui),
		await worktreeAt(portal, clone),
	];

	assert.deepEqual(
		worktrees.map(
			({ upToDateRefusal, removeRefusal, canBeRemoved, startCommand }) => [
				upToDateRefusal,
				removeRefusal,
				canBeRemoved,
				startCommand,
			],
		),
		[
			[
				'Session 1 "ui work" works here.',
				'Session 1 "ui work" works here.',
				false,
				undefined,
			],
			["Session 2 works here.", "Session 2 works here.", false, undefined],
		],
	);
});

test("two sessions in one worktree are both answered, the lowest number first, with and between them", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	await leadIn(portal, ui);
	await claimNewTask(portal, { session: 2, name: "public site page" });
	await claimNewTask(portal, { session: 1, name: "rebased commits" });

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(
		worktree.sessions.map(({ number }: { number: number }) => number),
		[1, 2],
	);
	assert.equal(
		worktree.removeRefusal,
		'Session 1 "rebased commits" and session 2 "public site page" work here.',
	);
});

test("three sessions in one worktree are joined with commas and one and", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	await leadIn(portal, ui);
	await leadIn(portal, ui);
	await claimNewTask(portal, { session: 1, name: "first" });
	await claimNewTask(portal, { session: 3, name: "third" });

	const worktree = await worktreeAt(portal, ui);

	assert.equal(
		worktree.upToDateRefusal,
		'Session 1 "first", session 2 and session 3 "third" work here.',
	);
});

test("a session is matched through a symbolic link to the worktree, and with a / at the end of its folder", async (t) => {
	const { portal, clones, ui } = await sceneWithUi(t);
	const link = clones.path("link to ui");
	symlinkSync(ui, link);
	await leadIn(portal, link);
	await leadIn(portal, `${ui}/`);

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(
		worktree.sessions.map(({ number }: { number: number }) => number),
		[1, 2],
	);
});

test("a session whose folder is not there, or is another, or that gave none, works in no worktree", async (t) => {
	const { portal, clones, clone, ui } = await sceneWithUi(t);
	await leadIn(portal, clones.path("missing"));
	await leadIn(portal, join(ui, "src"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const { body } = await worktreesOf(portal);

	assert.deepEqual(
		body.worktrees.map(({ sessions }: { sessions: unknown[] }) => sessions),
		[[], []],
	);
	assert.equal((await worktreeAt(portal, clone)).lastWorked, null);
});

test("a session of another project in the same folder does not work there for this one", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui, "XY");

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual([worktree.sessions, worktree.lastWorked], [[], null]);
});

test("the last time a session worked there is the newest sign of life of the sessions with its folder", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	portal.atMinute(4);
	await leadIn(portal, ui);
	portal.atMinute(9);
	await portal.get("/projects/AP/briefing?session=1");
	portal.atMinute(12);

	const worktree = await worktreeAt(portal, ui);

	assert.equal(worktree.lastWorked, "2026-12-04T12:09:00Z");
});

test("an ended session and a dead one do not work there, but their signs of life count for the last time one worked", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(5);
	await leadIn(portal, ui);
	portal.atMinute(5 + SILENCE_LIMIT_MINUTES + 1);

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(
		[
			worktree.sessions,
			worktree.lastWorked,
			worktree.removeRefusal,
			worktree.startCommand,
		],
		[[], "2026-12-04T12:05:00Z", null, `cd ${ui} && claude`],
	);
});

test("a worktree whose folder is gone has no start command, and a worktree with a session at work has none", async (t) => {
	const { portal, clones, clone, ui } = await sceneWithUi(t);
	const old = await clones.worktree(clone, "old");
	rmSync(old, { recursive: true, force: true });
	await leadIn(portal, ui);

	const answers = [await worktreeAt(portal, old), await worktreeAt(portal, ui)];

	assert.deepEqual(
		answers.map(({ gone, startCommand }) => [gone, startCommand]),
		[
			[true, undefined],
			[false, undefined],
		],
	);
});

test("a worktree with no branch, and one with no name, have no start command", async (t) => {
	const { portal, clones, clone } = await sceneWithUi(t);
	const detached = await clones.worktree(clone, "service");
	await clones.git(detached, "checkout", "-q", "--detach");
	const unnamed = clones.path("elsewhere");
	await clones.git(clone, "worktree", "add", "-q", "-b", "other", unnamed);

	const answers = [
		await worktreeAt(portal, detached),
		await worktreeAt(portal, unnamed),
	];

	assert.deepEqual(
		answers.map(({ branch, name, startCommand }) => [
			branch,
			name,
			startCommand,
		]),
		[
			[null, "service", undefined],
			["other", null, undefined],
		],
	);
});

test("a start command quotes its folder as the shell needs it", async (t) => {
	const { portal, ui } = await sceneWithUi(t, "my work");

	const worktree = await worktreeAt(portal, ui);

	assert.equal(worktree.startCommand, `cd '${ui}' && claude`);
});

test("a clone whose folder is gone is answered with its folder and gone, and no worktrees", async (t) => {
	const { portal, clone } = await sceneWithUi(t);
	rmSync(clone, { recursive: true, force: true });

	const { status, body } = await worktreesOf(portal);

	assert.deepEqual(
		[status, body.clone, body.worktrees],
		[200, { folder: clone, gone: true }, undefined],
	);
});

test("a list that fails is answered with the clone's folder and the script's line, and no worktrees", async (t) => {
	const { portal, clone } = await sceneReadByStandIn(
		t,
		"failure",
		LONG_LIMIT_MS,
	);

	const { status, body } = await worktreesOf(portal);

	assert.deepEqual(
		[status, body.clone, body.worktrees],
		[
			200,
			{ folder: clone, failure: "The worktree script failed: the last line" },
			undefined,
		],
	);
});

test("a list not done at its limit is answered as a failure", async (t) => {
	const { portal, clone } = await sceneReadByStandIn(
		t,
		"sleeper",
		SHORT_LIMIT_MS,
	);

	const { status, body } = await worktreesOf(portal);

	assert.deepEqual(
		[status, body.clone],
		[
			200,
			{
				folder: clone,
				failure: "The worktrees there could not be read within 0.3 seconds.",
			},
		],
	);
});

test("a list that refuses is answered as a failure with its line", async (t) => {
	const { portal, clone } = await sceneWithUi(t);
	rmSync(join(clone, ".git"), { recursive: true, force: true });

	const { status, body } = await worktreesOf(portal);

	assert.deepEqual(
		[status, body.clone],
		[200, { folder: clone, failure: `${clone} is in no git clone.` }],
	);
});

test("a list that names another main folder is a failure that says to make the clone known again", async (t) => {
	const { portal, clones, clone } = await sceneWithUi(t);
	const other = await clones.cloneWithNoRemote("other");
	rmSync(clone, { recursive: true, force: true });
	await clones.git(other, "worktree", "add", "-q", "-b", "taken", clone);

	const { status, body } = await worktreesOf(portal);

	assert.deepEqual(
		[status, body.clone, body.worktrees],
		[
			200,
			{
				folder: clone,
				failure: `${clone} is no longer the main folder of its clone: run install in its main folder.`,
			},
			undefined,
		],
	);
});

test("an unknown project is refused with 404 before the script runs", async (t) => {
	const runner = new RunnerThatRefuses();
	const { portal } = await scene(t, {
		worktreeScript: new WorktreeScript(runner),
	});

	const answer = await worktreesOf(portal, "ZZ");

	assert.equal(answer.status, 404);
	assert.deepEqual(runner.asked, []);
});

test("a clone made known in one project is not known in another", async (t) => {
	const { portal } = await sceneWithUi(t);

	const { body } = await worktreesOf(portal, "XY");

	assert.equal(body.clone, null);
});

test("a folder in the clone's folder that git does not list is not answered", async (t) => {
	const { portal, clones } = await sceneWithUi(t);
	mkdirSync(clones.path("work-loose"));

	const { body } = await worktreesOf(portal);

	assert.equal(body.worktrees.length, 2);
});

test("a session found dead that came back works there again", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	portal.atMinute(SILENCE_LIMIT_MINUTES + 1);
	await portal.get("/projects/AP/briefing?session=1");

	const worktree = await worktreeAt(portal, ui);

	assert.deepEqual(worktree.sessions, [{ number: 1 }]);
});

test("reading the worktrees adds no event", async (t) => {
	const { portal, ui } = await sceneWithUi(t);
	await leadIn(portal, ui);
	const kindsBefore = await eventKinds(portal, "AP");

	await worktreesOf(portal);

	assert.deepEqual(await eventKinds(portal, "AP"), kindsBefore);
});
