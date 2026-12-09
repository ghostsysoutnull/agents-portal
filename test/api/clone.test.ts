import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";
import { WorktreeClones } from "../templates/worktree-clones.ts";
import {
	isSleeperGoneSoon,
	type StandIn,
	standInRunner,
} from "../worktrees/stand-ins.ts";
import {
	eventKinds,
	handoffSections,
	Portal,
	type PortalOptions,
} from "./portal.ts";

const SHORT_LIMIT_MS = 300;
const LONG_LIMIT_MS = 10_000;

// A portal with the projects AP and XY and the session 1 of AP, and scratch
// clones for the test.
async function scene(t: TestContext, options: PortalOptions = {}) {
	const portal = new Portal(undefined, options);
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	return { portal, clones: new WorktreeClones(t) };
}

// The same, with the portal's script a stand-in limited to so many
// milliseconds.
function sceneWithStandIn(t: TestContext, standIn: StandIn, limitMs: number) {
	const runner = standInRunner(standIn, limitMs);
	return scene(t, { worktreeScript: new WorktreeScript(runner) });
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

async function locatedOf(portal: Portal, project = "AP") {
	const { body } = await portal.get(`/projects/${project}/events`);
	return body.events.filter(
		({ kind }: { kind: string }) => kind === "clone-located",
	);
}

function refusal(line: string) {
	return { status: 409, body: { refusal: line } };
}

test("a clone's main folder is made known: 200 with the clone as list has it, and clone-located by an API caller", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");

	const answer = await portal.post("/projects/AP/clone", { folder: clone });

	assert.deepEqual(answer, {
		status: 200,
		body: { clone: { folder: clone, mainBranch: "main" } },
	});
	const [located] = await locatedOf(portal);
	assert.deepEqual(
		[located.details, located.actor],
		[{ folder: clone }, { kind: "api" }],
	);
});

test("a clone with no main branch named is answered with none", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();

	const { body } = await portal.post("/projects/AP/clone", { folder: clone });

	assert.equal(body.clone.mainBranch, null);
});

test("a clone made known by a session is the session's, and the call is its sign of life", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();

	const answer = await portal.post("/projects/AP/clone", {
		folder: clone,
		session: 1,
	});

	assert.equal(answer.status, 200);
	const [located] = await locatedOf(portal);
	assert.deepEqual(located.actor, { kind: "session", session: 1 });
	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"session-seen",
		"clone-located",
	]);
});

test("the folder the project has already adds no event, and is answered as the first was", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();
	const first = await portal.post("/projects/AP/clone", { folder: clone });

	const again = await portal.post("/projects/AP/clone", { folder: clone });

	assert.deepEqual(again, first);
	assert.equal((await locatedOf(portal)).length, 1);
});

test("one folder is made known in each project on its own", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();
	await portal.post("/projects/AP/clone", { folder: clone });

	const answer = await portal.post("/projects/XY/clone", { folder: clone });

	assert.equal(answer.status, 200);
	assert.equal((await locatedOf(portal, "XY")).length, 1);
	assert.equal((await locatedOf(portal, "AP")).length, 1);
});

test("the folder is recorded as list names it: with a / at its end, without, and through a link, it is one clone and one event", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote("my work");
	const link = clones.path("link to work");
	symlinkSync(clone, link);

	const answers = [
		await portal.post("/projects/AP/clone", { folder: `${clone}/` }),
		await portal.post("/projects/AP/clone", { folder: clone }),
		await portal.post("/projects/AP/clone", { folder: link }),
	];

	assert.deepEqual(
		answers.map(({ status, body }) => [status, body.clone.folder]),
		[
			[200, clone],
			[200, clone],
			[200, clone],
		],
	);
	assert.deepEqual(
		(await locatedOf(portal)).map(
			({ details }: { details: object }) => details,
		),
		[{ folder: clone }],
	);
});

test("two calls with one folder at once add one event", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();

	const answers = await Promise.all([
		portal.post("/projects/AP/clone", { folder: clone }),
		portal.post("/projects/AP/clone", { folder: clone }),
	]);

	assert.deepEqual(
		answers.map(({ status }) => status),
		[200, 200],
	);
	assert.equal((await locatedOf(portal)).length, 1);
});

test("a folder that is not there, or is a file, is refused with 409, and nothing is added", async (t) => {
	const { portal, clones } = await scene(t);
	const missing = clones.path("missing");
	const file = clones.path("a file");
	writeFileSync(file, "");

	const answers = [
		await portal.post("/projects/AP/clone", { folder: missing }),
		await portal.post("/projects/AP/clone", { folder: file }),
	];

	assert.deepEqual(answers, [
		refusal(`${missing} is not there.`),
		refusal(`${file} is not there.`),
	]);
	assert.deepEqual(await locatedOf(portal), []);
});

test("a worktree's folder, or a folder in the main folder, is refused as not the main folder", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	const inside = join(clone, "src");
	mkdirSync(inside);

	const answers = [
		await portal.post("/projects/AP/clone", { folder: ui }),
		await portal.post("/projects/AP/clone", { folder: inside }),
	];

	assert.deepEqual(answers, [
		refusal(`${ui} is not the main folder of its clone: ${clone} is.`),
		refusal(`${inside} is not the main folder of its clone: ${clone} is.`),
	]);
	assert.deepEqual(await locatedOf(portal), []);
});

test("a folder in no git clone is refused with the script's line", async (t) => {
	const { portal, clones } = await scene(t);
	const folder = clones.path();

	const answer = await portal.post("/projects/AP/clone", { folder });

	assert.deepEqual(answer, refusal(`${folder} is in no git clone.`));
	assert.deepEqual(await locatedOf(portal), []);
});

test("a bare clone is refused with the script's line", async (t) => {
	const { portal, clones } = await scene(t);
	const bare = clones.path("bare.git");
	await clones.git(clones.path(), "init", "-q", "--bare", "-b", "main", bare);

	const answer = await portal.post("/projects/AP/clone", { folder: bare });

	assert.deepEqual(answer, refusal("A bare clone has no main folder."));
});

test("a script that fails is refused with the last line it wrote on its error output", async (t) => {
	const { portal, clones } = await sceneWithStandIn(
		t,
		"failure",
		LONG_LIMIT_MS,
	);

	const answer = await portal.post("/projects/AP/clone", {
		folder: clones.path(),
	});

	assert.deepEqual(
		answer,
		refusal("The worktree script failed: the last line"),
	);
	assert.deepEqual(await locatedOf(portal), []);
});

test("a script still running at its limit is stopped with every program it started, and refused", async (t) => {
	const { portal, clones } = await sceneWithStandIn(
		t,
		"sleeper",
		SHORT_LIMIT_MS,
	);
	const folder = clones.path();

	const answer = await portal.post("/projects/AP/clone", { folder });

	assert.deepEqual(
		answer,
		refusal("The worktrees there could not be read within 0.3 seconds."),
	);
	assert.ok(await isSleeperGoneSoon(folder), "its own program is stopped");
	assert.deepEqual(await locatedOf(portal), []);
});

test("the portal goes on answering other calls while the script runs", async (t) => {
	const { portal, clones } = await sceneWithStandIn(t, "sleeper", 1_500);
	let isCloneAnswered = false;
	const cloneCall = portal
		.post("/projects/AP/clone", { folder: clones.path() })
		.then((answer) => {
			isCloneAnswered = true;
			return answer;
		});

	const other = await portal.get("/projects/AP");

	assert.equal(other.status, 200);
	assert.equal(isCloneAnswered, false);
	assert.equal((await cloneCall).status, 409);
});

for (const [why, folder] of [
	["empty", ""],
	["white space alone", " "],
	["not a whole path", "src"],
	["a path of Windows", "C:/Users/me"],
	["with a line break", "/a\nb"],
	["with a carriage return", "/a\rb"],
	["ending in a line break", "/home/me/x\n"],
	["with a NUL character", "/a\0b"],
	["a number", 7],
] as const) {
	test(`a folder ${why} is refused with 400, and the script does not run`, async (t) => {
		const runner = new RunnerThatRefuses();
		const { portal } = await scene(t, {
			worktreeScript: new WorktreeScript(runner),
		});

		const answer = await portal.post("/projects/AP/clone", { folder });

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, /"folder"/);
		assert.deepEqual(runner.asked, []);
	});
}

test("a call with no folder is refused with 400", async (t) => {
	const { portal } = await scene(t);

	const answer = await portal.post("/projects/AP/clone", { session: 1 });

	assert.equal(answer.status, 400);
});

test("an unknown project, an unknown session and an ended one are refused before the script runs", async (t) => {
	const runner = new RunnerThatRefuses();
	const { portal } = await scene(t, {
		worktreeScript: new WorktreeScript(runner),
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	const folder = "/home/me/agents-portal";

	const answers = await Promise.all([
		portal.post("/projects/ZZ/clone", { folder }),
		portal.post("/projects/AP/clone", { folder, session: 9 }),
		portal.post("/projects/AP/clone", { folder, session: 2 }),
	]);

	assert.deepEqual(
		answers.map(({ status }) => status),
		[404, 404, 409],
	);
	assert.match(
		answers[2]?.body.refusal,
		/^Session 2 in project AP has handed off/,
	);
	assert.deepEqual(runner.asked, []);
});

test("a refused call that names a session is its sign of life", async (t) => {
	const { portal, clones } = await scene(t);
	const kindsBefore = await eventKinds(portal, "AP");

	const answer = await portal.post("/projects/AP/clone", {
		folder: clones.path("missing"),
		session: 1,
	});

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventKinds(portal, "AP"), [
		...kindsBefore,
		"session-seen",
	]);
});

test("the clone made known stands in the Activity page's feed, with its folder and its session", async (t) => {
	const { portal, clones } = await scene(t);
	const clone = await clones.cloneWithNoRemote();
	await portal.post("/projects/AP/clone", { folder: clone, session: 1 });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "clone-located",
		session: 1,
		folder: clone,
	});
});
