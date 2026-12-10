import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { RunningScripts } from "../../src/worktrees/running-scripts.ts";
import type {
	ScriptEnd,
	ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import {
	type ListedWorktree,
	type Listing,
	WorktreeScript,
} from "../../src/worktrees/worktree-script.ts";
import {
	isGroupThere,
	sleeperStarted,
	standInRunner,
	TEST_STOP_GRACE,
} from "../worktrees/stand-ins.ts";
import {
	eventKinds,
	handoffSections,
	Portal,
	worktreeEventsOf,
} from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;
// Long past the test: only the portal's stop ends the sleeper.
const LONG_LIMIT_MS = 60_000;

// Stands in for the script without running it: list answers with the
// listing, and each change ends as the test last said, with what it was
// asked kept.
class ScriptedRunner implements ScriptRunning {
	readonly changesAsked: { folder: string; args: readonly string[] }[] = [];
	#listEnd: ScriptEnd;
	#changeEnd: ScriptEnd = answered({});

	constructor(listing: Listing) {
		this.#listEnd = answered(listing);
	}

	listWith(end: ScriptEnd): void {
		this.#listEnd = end;
	}

	endChangesWith(end: ScriptEnd): void {
		this.#changeEnd = end;
	}

	async run(folder: string, args: readonly string[]): Promise<ScriptEnd> {
		if (args[0] === "list") {
			return this.#listEnd;
		}
		this.changesAsked.push({ folder, args });
		return this.#changeEnd;
	}
}

function answered(answer: object): ScriptEnd {
	return {
		kind: "ended",
		code: 0,
		output: JSON.stringify(answer),
		errorOutput: "",
	};
}

function refused(refusal: string): ScriptEnd {
	const output = JSON.stringify({ refusal });
	return { kind: "ended", code: 1, output, errorOutput: "" };
}

// A scratch main folder, removed after the test, with its worktrees beside
// it: only the main folder is on the disk.
function mainFolderFor(t: TestContext): string {
	const parent = realpathSync(mkdtempSync(join(tmpdir(), "worktree-changes-")));
	t.after(() => rmSync(parent, { recursive: true, force: true }));
	const main = join(parent, "agents-portal");
	mkdirSync(main);
	return main;
}

// A worktree as list writes it, with a name and a branch, and nothing that
// refuses a change, unless the test says otherwise.
function worktree(
	main: string,
	name: string,
	fields: Partial<ListedWorktree> = {},
): ListedWorktree {
	return {
		folder: `${main}-${name}`,
		name,
		main: false,
		gone: false,
		branch: name,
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

function listingOf(main: string, others: readonly ListedWorktree[]): Listing {
	return {
		clone: {
			folder: main,
			mainBranch: "main",
			lastFetch: null,
			changing: false,
		},
		worktrees: [
			worktree(main, "", {
				folder: main,
				name: null,
				main: true,
				branch: "main",
				upToDateRefusal: "The main folder is not changed.",
				removeRefusal: "The main folder is not changed.",
			}),
			...others,
		],
	};
}

// The projects AP and XY, AP's clone made known at a scratch main folder
// with its worktree ui, which the stand-in lists, and the sessions 1, live
// and in no folder, and 2, handed off. The changes run on the stand-in too,
// unless the test gives them a runner of their own.
async function scene(t: TestContext, changeRunner?: ScriptRunning) {
	const main = mainFolderFor(t);
	const ui = worktree(main, "ui");
	const runner = new ScriptedRunner(listingOf(main, [ui]));
	const worktreeScript = new WorktreeScript({
		list: runner,
		change: changeRunner ?? runner,
	});
	const portal = new Portal(undefined, { worktreeScript });
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/AP/clone", { folder: main });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	return { portal, runner, main, ui };
}

// A session of AP that took the lead in the folder: its number.
async function leadIn(portal: Portal, folder: string): Promise<number> {
	const { body } = await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		folder,
	});
	return body.session;
}

const MAKE = "/projects/AP/worktrees";
const BRING_UI = "/projects/AP/worktrees/ui/bring-up-to-date";
const REMOVE_UI = "/projects/AP/worktrees/ui/remove";

// Each of the three calls, with a body that fits and the answer its script
// ends with.
const CHANGES = [
	{ what: "making", address: MAKE, body: { name: "ui" } },
	{ what: "bringing up to date", address: BRING_UI, body: {} },
	{ what: "removing", address: REMOVE_UI, body: {} },
] as const;

function madeAnswer(ui: ListedWorktree) {
	return { worktree: ui, steps: "none" };
}

// --- Making ----------------------------------------------------------------

test("making runs make with the name, --json, --undo-conflict and --asked, in the clone's main folder", async (t) => {
	const { portal, runner, main, ui } = await scene(t);
	runner.endChangesWith(answered(madeAnswer(ui)));

	await portal.post(MAKE, { name: "ui" });

	assert.deepEqual(runner.changesAsked, [
		{
			folder: main,
			args: ["make", "ui", "--json", "--undo-conflict", "--asked"],
		},
	]);
});

test("making answers 200 with the worktree as GET has it, and its steps", async (t) => {
	const { portal, runner, ui } = await scene(t);
	runner.endChangesWith(answered(madeAnswer(ui)));

	const answer = await portal.post(MAKE, { name: "ui" });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			worktree: {
				...ui,
				sessions: [],
				lastWorked: null,
				canBeRemoved: true,
				startCommand: `cd ${ui.folder} && claude`,
			},
			steps: "none",
		},
	});
});

test("making answers the last lines of steps that failed, and the script's warning", async (t) => {
	const { portal, runner, ui } = await scene(t);
	const stepsOutput = "npm ci\nnpm ERR! it failed\n";
	const warning = "This worktree has no registration of the portal.";
	runner.endChangesWith(
		answered({ worktree: ui, steps: "failed", stepsOutput, warning }),
	);

	const { body } = await portal.post(MAKE, { name: "ui" });

	assert.deepEqual(
		[body.steps, body.stepsOutput, body.warning],
		["failed", stepsOutput, warning],
	);
});

test("a making adds worktree-made with the worktree's name, branch, folder and head, its steps, where and the session", async (t) => {
	const { portal, runner, ui } = await scene(t);
	runner.endChangesWith(
		answered({ worktree: ui, steps: "failed", stepsOutput: "x" }),
	);

	await portal.post(MAKE, { name: "ui", where: "page", session: 1 });

	assert.deepEqual(await worktreeEventsOf(portal), [
		{
			kind: "worktree-made",
			details: {
				name: "ui",
				branch: "ui",
				folder: ui.folder,
				head: "dee4f47",
				steps: "failed",
				where: "page",
			},
			actor: { kind: "session", session: 1 },
		},
	]);
});

test("a making with no where and no session is recorded with no where, by an API caller", async (t) => {
	const { portal, runner, ui } = await scene(t);
	runner.endChangesWith(answered(madeAnswer(ui)));

	await portal.post(MAKE, { name: "ui" });

	const [made] = await worktreeEventsOf(portal);
	assert.deepEqual(
		[made?.details, made?.actor],
		[
			{
				name: "ui",
				branch: "ui",
				folder: ui.folder,
				head: "dee4f47",
				steps: "none",
			},
			{ kind: "api" },
		],
	);
});

test("a session at work in the folder a making will have does not refuse it: there is no worktree yet", async (t) => {
	const { portal, runner, main } = await scene(t);
	const web = worktree(main, "web");
	await leadIn(portal, web.folder);
	runner.endChangesWith(answered(madeAnswer(web)));

	const answer = await portal.post(MAKE, { name: "web" });

	assert.equal(answer.status, 200);
});

for (const [why, name] of [
	["missing", undefined],
	["empty", ""],
	["of two lines", "ui\nweb"],
	["ending in a line break", "ui\n"],
	["of a carriage return", "ui\rweb"],
	["holding a NUL", "ui\u0000"],
	["of 101 characters", "a".repeat(101)],
	["not text", 7],
] as const) {
	test(`a name ${why} is refused with 400, and the script does not run`, async (t) => {
		const { portal, runner } = await scene(t);

		const answer = await portal.post(MAKE, { name });

		assert.equal(answer.status, 400);
		assert.deepEqual(runner.changesAsked, []);
	});
}

test("a name of 100 characters, or of whitespace alone, is handed to the script, which judges it", async (t) => {
	const { portal, runner } = await scene(t);
	runner.endChangesWith(
		refused(
			"A name is lower-case letters, digits and dashes, and not the main branch's.",
		),
	);

	const answers = [
		await portal.post(MAKE, { name: "a".repeat(100) }),
		await portal.post(MAKE, { name: "   " }),
	];

	assert.deepEqual(
		answers.map(({ status, body }) => [status, body.refusal]),
		[
			[
				409,
				"A name is lower-case letters, digits and dashes, and not the main branch's.",
			],
			[
				409,
				"A name is lower-case letters, digits and dashes, and not the main branch's.",
			],
		],
	);
	assert.deepEqual(
		runner.changesAsked.map(({ args }) => args[1]),
		["a".repeat(100), "   "],
	);
});

// --- Bringing up to date and removing ----------------------------------------

test("bringing up to date runs bring-up-to-date with the name of the address, --json, --undo-conflict and --asked", async (t) => {
	const { portal, runner, main, ui } = await scene(t);
	runner.endChangesWith(
		answered({ ...madeAnswer(ui), from: "0123abc", to: "dee4f47" }),
	);

	await portal.post(BRING_UI, {});

	assert.deepEqual(runner.changesAsked, [
		{
			folder: main,
			args: ["bring-up-to-date", "ui", "--json", "--undo-conflict", "--asked"],
		},
	]);
});

test("bringing up to date answers the worktree as GET has it, its steps, and the commits it was at before and after", async (t) => {
	const { portal, runner, ui } = await scene(t);
	runner.endChangesWith(
		answered({ worktree: ui, steps: "ran", from: "0123abc", to: "dee4f47" }),
	);

	const answer = await portal.post(BRING_UI, {});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			worktree: {
				...ui,
				sessions: [],
				lastWorked: null,
				canBeRemoved: true,
				startCommand: `cd ${ui.folder} && claude`,
			},
			steps: "ran",
			from: "0123abc",
			to: "dee4f47",
		},
	});
});

test("a bringing up to date adds worktree-brought-up-to-date with the name, the branch, from, to, the steps and where", async (t) => {
	const { portal, runner, ui } = await scene(t);
	runner.endChangesWith(
		answered({ worktree: ui, steps: "ran", from: "0123abc", to: "dee4f47" }),
	);

	await portal.post(BRING_UI, { where: "page" });

	assert.deepEqual(await worktreeEventsOf(portal), [
		{
			kind: "worktree-brought-up-to-date",
			details: {
				name: "ui",
				branch: "ui",
				from: "0123abc",
				to: "dee4f47",
				steps: "ran",
				where: "page",
			},
			actor: { kind: "api" },
		},
	]);
});

test("removing runs remove with the name, --json and --asked, and no --undo-conflict", async (t) => {
	const { portal, runner, main } = await scene(t);
	runner.endChangesWith(
		answered({ removed: { name: "ui", branch: "ui", head: "dee4f47" } }),
	);

	await portal.post(REMOVE_UI, {});

	assert.deepEqual(runner.changesAsked, [
		{ folder: main, args: ["remove", "ui", "--json", "--asked"] },
	]);
});

test("removing answers what was removed, and the script's warning", async (t) => {
	const { portal, runner } = await scene(t);
	const removed = { name: "ui", branch: "ui", head: "dee4f47" };
	const warning =
		"Git could not delete all of /home/me/agents-portal-ui: x. Delete what is left by hand.";
	runner.endChangesWith(answered({ removed, warning }));

	const answer = await portal.post(REMOVE_UI, {});

	assert.deepEqual(answer, { status: 200, body: { removed, warning } });
});

test("a removal adds worktree-removed with the name, the branch and the commit, where and the session", async (t) => {
	const { portal, runner } = await scene(t);
	const removed = { name: "ui", branch: "ui", head: "dee4f47" };
	runner.endChangesWith(answered({ removed }));

	await portal.post(REMOVE_UI, { where: "page", session: 1 });

	assert.deepEqual(await worktreeEventsOf(portal), [
		{
			kind: "worktree-removed",
			details: { ...removed, where: "page" },
			actor: { kind: "session", session: 1 },
		},
	]);
});

for (const address of [BRING_UI, REMOVE_UI]) {
	test(`a live session at work in the worktree refuses ${address} with 409 and the line that names it, and the script does not run`, async (t) => {
		const { portal, runner, ui } = await scene(t);
		await leadIn(portal, ui.folder);

		const answer = await portal.post(address, {});

		assert.deepEqual(answer, {
			status: 409,
			body: { refusal: "Session 3 works here." },
		});
		assert.deepEqual(runner.changesAsked, []);
	});
}

test("two sessions at work are both named, the lowest number first", async (t) => {
	const { portal, ui } = await scene(t);
	await leadIn(portal, ui.folder);
	await leadIn(portal, ui.folder);

	const answer = await portal.post(REMOVE_UI, {});

	assert.equal(answer.body.refusal, "Session 3 and session 4 work here.");
});

test("a session found dead, or handed off, in the worktree does not refuse it", async (t) => {
	const { portal, runner, ui } = await scene(t);
	await leadIn(portal, ui.folder);
	await leadIn(portal, ui.folder);
	await portal.post("/projects/AP/sessions/4/handoff", handoffSections());
	portal.atMinute(SILENCE_LIMIT_MINUTES + 1);
	runner.endChangesWith(
		answered({ removed: { name: "ui", branch: "ui", head: "dee4f47" } }),
	);

	const answer = await portal.post(REMOVE_UI, {});

	assert.equal(answer.status, 200);
});

test("a session at work in another worktree, or in the main folder, does not refuse this one", async (t) => {
	const { portal, runner, main } = await scene(t);
	await leadIn(portal, main);
	await leadIn(portal, `${main}-web`);
	runner.endChangesWith(
		answered({ removed: { name: "ui", branch: "ui", head: "dee4f47" } }),
	);

	const answer = await portal.post(REMOVE_UI, {});

	assert.equal(answer.status, 200);
});

test("a session at work in a worktree of the same name in another project does not refuse it", async (t) => {
	const { portal, runner, ui } = await scene(t);
	await portal.post("/projects/XY/lead", {
		agent: "Claude Code",
		folder: ui.folder,
	});
	runner.endChangesWith(
		answered({ removed: { name: "ui", branch: "ui", head: "dee4f47" } }),
	);

	const answer = await portal.post(REMOVE_UI, {});

	assert.equal(answer.status, 200);
});

test("a name the list does not have is left to the script, whose line of no worktree is answered with 404", async (t) => {
	const { portal, runner } = await scene(t);
	runner.endChangesWith(refused("There is no worktree web."));

	const answer = await portal.post("/projects/AP/worktrees/web/remove", {});

	assert.deepEqual(answer, {
		status: 404,
		body: { refusal: "There is no worktree web." },
	});
});

for (const [why, name] of [
	["holding a NUL", "ui%00"],
	["of 101 characters", "a".repeat(101)],
	["of two lines", "ui%0Aweb"],
] as const) {
	test(`a name in the address ${why} is refused with 400, and the script does not run`, async (t) => {
		const { portal, runner } = await scene(t);

		const answer = await portal.post(
			`/projects/AP/worktrees/${name}/remove`,
			{},
		);

		assert.deepEqual([answer.status, runner.changesAsked], [400, []]);
	});
}

// --- The refusals every change shares, in their order ---------------------

for (const { what, address, body } of CHANGES) {
	test(`${what}: a where other than page is refused with 400, before the session is read`, async (t) => {
		const { portal, runner } = await scene(t);
		const kindsBefore = await eventKinds(portal, "AP");

		const answers = [
			await portal.post(address, { ...body, where: "terminal", session: 1 }),
			await portal.post(address, { ...body, where: "", session: 1 }),
		];

		assert.deepEqual(
			answers.map(({ status }) => status),
			[400, 400],
		);
		assert.deepEqual(runner.changesAsked, []);
		assert.deepEqual(await eventKinds(portal, "AP"), kindsBefore);
	});

	test(`${what}: an unknown project is refused with 404, and the script does not run`, async (t) => {
		const { portal, runner } = await scene(t);

		const answer = await portal.post(address.replace("/AP/", "/ZZ/"), body);

		assert.deepEqual([answer.status, runner.changesAsked], [404, []]);
	});

	test(`${what}: an unknown session is refused with 404, and an ended one with 409`, async (t) => {
		const { portal, runner } = await scene(t);

		const answers = [
			await portal.post(address, { ...body, session: 9 }),
			await portal.post(address, { ...body, session: 2 }),
		];

		assert.deepEqual(
			answers.map(({ status }) => status),
			[404, 409],
		);
		assert.deepEqual(runner.changesAsked, []);
	});

	test(`${what}: with no clone known it is refused with 409, and the call is the session's sign of life`, async (t) => {
		const { portal, runner } = await scene(t);
		const xyAddress = address.replace("/AP/", "/XY/");
		await portal.post("/projects/XY/lead", { agent: "Claude Code" });

		const answer = await portal.post(xyAddress, { ...body, session: 1 });

		assert.deepEqual(answer, {
			status: 409,
			body: {
				refusal: "The portal does not know where this project's clone is.",
			},
		});
		assert.deepEqual(runner.changesAsked, []);
		assert.equal((await eventKinds(portal, "XY")).at(-1), "session-seen");
	});

	test(`${what}: a clone whose folder is gone is refused with 409 and its folder`, async (t) => {
		const { portal, runner, main } = await scene(t);
		rmSync(main, { recursive: true });

		const answer = await portal.post(address, body);

		assert.deepEqual(answer, {
			status: 409,
			body: { refusal: `The clone was at ${main}, and is not there now.` },
		});
		assert.deepEqual(runner.changesAsked, []);
	});

	test(`${what}: a list that names another main folder is refused with 409, and nothing is changed`, async (t) => {
		const { portal, runner, main } = await scene(t);
		runner.listWith(answered(listingOf(`${main}-elsewhere`, [])));

		const answer = await portal.post(address, body);

		assert.deepEqual(answer, {
			status: 409,
			body: {
				refusal: `${main} is no longer the main folder of its clone: run install in its main folder.`,
			},
		});
		assert.deepEqual(runner.changesAsked, []);
	});

	test(`${what}: a list that fails is refused with 409 and its line`, async (t) => {
		const { portal, runner } = await scene(t);
		runner.listWith({
			kind: "ended",
			code: 1,
			output: "",
			errorOutput: "fatal: git broke\n",
		});

		const answer = await portal.post(address, body);

		assert.deepEqual(
			[answer.status, answer.body.refusal, runner.changesAsked],
			[409, "The worktree script failed: fatal: git broke", []],
		);
	});

	test(`${what}: a list not done at its limit is refused with 409`, async (t) => {
		const { portal, runner } = await scene(t);
		runner.listWith({
			kind: "stopped",
			limit: Temporal.Duration.from({ seconds: 20 }),
		});

		const answer = await portal.post(address, body);

		assert.deepEqual(
			[answer.status, answer.body.refusal],
			[409, "The worktrees there could not be read within 20 seconds."],
		);
	});

	test(`${what}: what the script refuses is answered with 409 and its line, and adds no event`, async (t) => {
		const { portal, runner } = await scene(t);
		runner.endChangesWith(
			refused("Another worktree of this clone is being changed."),
		);

		const answer = await portal.post(address, body);

		assert.deepEqual(answer, {
			status: 409,
			body: { refusal: "Another worktree of this clone is being changed." },
		});
		assert.deepEqual(await worktreeEventsOf(portal), []);
	});

	test(`${what}: a script that fails is answered with 409 and its last line, and adds no event`, async (t) => {
		const { portal, runner } = await scene(t);
		runner.endChangesWith({
			kind: "ended",
			code: 1,
			output: "",
			errorOutput: "a first line\nfatal: git cannot do it now\n",
		});

		const answer = await portal.post(address, body);

		assert.deepEqual(
			[answer.status, answer.body.refusal],
			[409, "The worktree script failed: fatal: git cannot do it now"],
		);
		assert.deepEqual(await worktreeEventsOf(portal), []);
	});

	test(`${what}: a run stopped at its limit is answered with 409, and adds no event`, async (t) => {
		const { portal, runner } = await scene(t);
		runner.endChangesWith({
			kind: "stopped",
			limit: Temporal.Duration.from({ minutes: 15 }),
		});

		const answer = await portal.post(address, body);

		assert.deepEqual(answer, {
			status: 409,
			body: { refusal: "It was not done after 15 minutes, and was stopped." },
		});
		assert.deepEqual(await worktreeEventsOf(portal), []);
	});

	test(`${what}: a run under way when the portal stops is answered with 409 once its script's group has ended, and adds no event`, async (t) => {
		const runningScripts = new RunningScripts(TEST_STOP_GRACE);
		const sleeper = standInRunner("sleeper", LONG_LIMIT_MS, runningScripts);
		const { portal, main } = await scene(t, sleeper);
		const answering = portal.post(address, body);
		await sleeperStarted(main);

		const stopped = runningScripts.stopAll();
		const answer = await answering;

		assert.deepEqual(
			[answer, isGroupThere(main)],
			[{ status: 409, body: { refusal: "The portal is stopping." } }, false],
		);
		assert.deepEqual(await worktreeEventsOf(portal), []);
		await stopped;
	});
}
