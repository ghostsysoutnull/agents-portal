import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { type TestContext, test } from "node:test";
import { writeRegistration } from "./repositories.ts";
import { ServedPortal } from "./served-portal.ts";
import { type Call, type Reply, StandInPortal } from "./stand-in-portal.ts";
import { WorktreeClones } from "./worktree-clones.ts";

// Never the real portal's address. Port 9 is one where nothing listens.
const NO_PORTAL_URL = "http://127.0.0.1:9/mcp/AP";

// An installed clone registered with the portal at the url, and its worktree
// ui made by hand.
async function scene(t: TestContext, mcpUrl: string) {
	const clones = new WorktreeClones(t);
	return { clones, ...(await sceneIn(clones, mcpUrl)) };
}

// The same, in scratch clones the test has already.
async function sceneIn(clones: WorktreeClones, mcpUrl: string) {
	const clone = await clones.installedClone();
	writeRegistration(clone, mcpUrl);
	const ui = await clones.worktree(clone, "ui");
	return { clone, ui };
}

// A stand-in that answers the sessions given to the GET of sessions, and
// takes every report.
async function standIn(
	t: TestContext,
	sessions: readonly object[] = [],
	answerSessions?: Reply,
): Promise<StandInPortal> {
	const portal = await StandInPortal.start((call: Call) =>
		call.method === "GET"
			? (answerSessions ?? { status: 200, body: { sessions } })
			: { status: 200, body: { report: call.body } },
	);
	t.after(() => portal.stop());
	return portal;
}

function live(number: number, folder: string, name?: string) {
	return {
		number,
		state: "live",
		folder,
		...(name === undefined ? {} : { name }),
	};
}

function callsOf(portal: StandInPortal) {
	return portal.calls.map(({ method, path, body }) => ({ method, path, body }));
}

test("from the terminal, a removal asks the portal for the sessions, then reports what it removed", async (t) => {
	const portal = await standIn(t);
	const { clones, clone, ui } = await scene(t, portal.mcpUrl());
	const head = (await clones.git(ui, "rev-parse", "HEAD")).slice(0, 7);

	const run = await clones.script(clone, ["remove", "ui", "--session", "7"]);

	assert.equal(run.code, 0, run.stderr);
	assert.deepEqual(callsOf(portal), [
		{ method: "GET", path: "/api/projects/AP/sessions", body: undefined },
		{
			method: "POST",
			path: "/api/projects/AP/worktrees/reports",
			body: { what: "removed", name: "ui", branch: "ui", head, session: 7 },
		},
	]);
});

test("a making is reported with its folder, its head and its steps, and asks nothing first", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	writeRegistration(clone, portal.mcpUrl());
	const head = (await clones.git(clone, "rev-parse", "HEAD")).slice(0, 7);

	await clones.script(clone, ["make", "ui"]);

	assert.deepEqual(callsOf(portal), [
		{
			method: "POST",
			path: "/api/projects/AP/worktrees/reports",
			body: {
				what: "made",
				name: "ui",
				branch: "ui",
				folder: `${clone}-ui`,
				head,
				steps: "none",
			},
		},
	]);
});

test("a bringing up to date is reported with from and to, and its steps", async (t) => {
	const portal = await standIn(t);
	const { clones, clone, ui } = await scene(t, portal.mcpUrl());
	const head = (await clones.git(ui, "rev-parse", "HEAD")).slice(0, 7);

	await clones.script(clone, ["bring-up-to-date", "ui"]);

	assert.deepEqual(portal.calls.at(-1)?.body, {
		what: "brought-up-to-date",
		name: "ui",
		branch: "ui",
		from: head,
		to: head,
		steps: "none",
	});
});

test("the portal records the report as the session's, at the terminal", async (t) => {
	const portal = await ServedPortal.start();
	t.after(() => portal.stop());
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const { clones, clone } = await scene(t, portal.mcpUrl());

	const run = await clones.script(clone, ["remove", "ui", "--session", "1"]);

	assert.equal(run.code, 0, run.stderr);
	const [removed] = await portal.events("worktree-removed");
	assert.deepEqual(
		[removed.details.where, removed.actor],
		["terminal", { kind: "session", session: 1 }],
	);
});

test("a live session at work in the worktree refuses it, named as the pages write it, and nothing is changed", async (t) => {
	const clones = new WorktreeClones(t);
	const link = clones.path("link-to-ui");
	const portal = await standIn(t, [live(64, link, "public site page")]);
	const { clone, ui } = await sceneIn(clones, portal.mcpUrl());
	symlinkSync(ui, link);
	const before = await clones.stateOf(clone);

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: 'Session 64 "public site page" works here.\n',
	});
	assert.equal(await clones.stateOf(clone), before);
	assert.deepEqual(
		portal.calls.map(({ method }) => method),
		["GET"],
	);
});

test("two live sessions at work there are named lowest first, with and between them, one without a name", async (t) => {
	const clones = new WorktreeClones(t);
	const ui = `${clones.path("work")}-ui`;
	const portal = await standIn(t, [
		live(64, ui, "public site page"),
		live(62, ui),
	]);
	const { clone } = await sceneIn(clones, portal.mcpUrl());

	const run = await clones.script(clone, ["bring-up-to-date", "ui", "--json"]);

	assert.deepEqual(JSON.parse(run.stdout), {
		refusal: 'Session 62 and session 64 "public site page" work here.',
	});
});

test("a dead or ended session there, or a live one elsewhere, refuses nothing", async (t) => {
	const clones = new WorktreeClones(t);
	const ui = `${clones.path("work")}-ui`;
	const portal = await standIn(t, [
		{ number: 1, state: "dead", folder: ui },
		{ number: 2, state: "ended", folder: ui },
		live(3, clones.path("work")),
		{ number: 4, state: "live" },
	]);
	const { clone } = await sceneIn(clones, portal.mcpUrl());

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
});

test("a rule of a refusal comes first, and then nothing is asked", async (t) => {
	const portal = await standIn(t);
	const { clones, clone, ui } = await scene(t, portal.mcpUrl());
	await clones.git(clone, "worktree", "lock", ui);

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.equal(
		run.stderr,
		"It is locked: unlock it with git worktree unlock.\n",
	);
	assert.deepEqual(portal.calls, []);
});

test("a portal that does not answer within the wait is said, and the run goes on and says the record lacks it", async (t) => {
	const portal = await StandInPortal.start(() => "never");
	t.after(() => portal.stop());
	const { clones, clone } = await scene(t, portal.mcpUrl());
	const startedAt = performance.now();

	const run = await clones.script(clone, ["remove", "ui"], {
		PORTAL_SCRIPT_TIMEOUT: "0.5",
	});

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the worktree ui and its branch are removed.\n",
		stderr:
			"The portal did not answer: a session at work there is not seen.\nThe portal did not answer: the record lacks this change.\n",
	});
	assert.ok(performance.now() - startedAt < 5_000);
});

test("a portal that refuses both says its lines, and the run still ends with 0", async (t) => {
	const portal = await StandInPortal.start(() => ({
		status: 404,
		body: { refusal: "There is no project with the key AP: create it first." },
	}));
	t.after(() => portal.stop());
	const { clones, clone } = await scene(t, portal.mcpUrl());

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.deepEqual(
		[run.code, run.stderr],
		[
			0,
			"The portal refused to say which sessions work there: There is no project with the key AP: create it first. A session at work there is not seen.\nThe portal refused the report: There is no project with the key AP: create it first.\n",
		],
	);
});

test("with no portal at the address, the run goes on, and says the record lacks the change", async (t) => {
	const { clones, clone } = await scene(t, NO_PORTAL_URL);

	const run = await clones.script(clone, ["make", "web"]);

	assert.deepEqual(
		[run.code, run.stderr],
		[0, "The portal did not answer: the record lacks this change.\n"],
	);
});

test("with no registration, it says once that sessions are not seen and the record will lack the change, and goes on", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	await clones.worktree(clone, "ui");

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.deepEqual(
		[run.code, run.stderr],
		[
			0,
			`No registration of the portal in ${clone}: a session at work there is not seen, and the record will lack this change.\n`,
		],
	);
});

test("with --asked, nothing is asked or reported, and no line is said of the portal", async (t) => {
	const portal = await standIn(t);
	const { clones, clone } = await scene(t, portal.mcpUrl());

	const run = await clones.script(clone, ["remove", "ui", "--asked"]);

	assert.deepEqual([run.code, run.stderr], [0, ""]);
	assert.deepEqual(portal.calls, []);
});

test("a removal of a branch with no worktree asks nothing, and is reported", async (t) => {
	const portal = await standIn(t);
	const { clones, clone } = await scene(t, portal.mcpUrl());
	await clones.git(clone, "branch", "left");

	await clones.script(clone, ["remove", "left"]);

	assert.deepEqual(
		portal.calls.map(({ method }) => method),
		["POST"],
	);
});

test("a bringing up to date stopped at a conflict reports nothing", async (t) => {
	const portal = await standIn(t);
	const { clones, clone, ui } = await scene(t, portal.mcpUrl());
	await clones.commitFile(ui, "same.txt", "from ui");
	await clones.commitFile(clone, "same.txt", "from main");
	await clones.git(clone, "push", "-q", "origin", "main");

	const run = await clones.script(clone, ["bring-up-to-date", "ui"]);

	assert.equal(run.code, 1);
	assert.deepEqual(
		portal.calls.map(({ method }) => method),
		["GET"],
	);
});

test("a sessions answer that is not what the portal answers is said as refused, and the run goes on", async (t) => {
	const portal = await standIn(t, [], { status: 200, text: "not JSON" });
	const { clones, clone } = await scene(t, portal.mcpUrl());

	const run = await clones.script(clone, ["remove", "ui"]);

	assert.equal(run.code, 0);
	assert.match(
		run.stderr,
		/^The portal refused to say which sessions work there: not JSON\. A session at work there is not seen\.\n/,
	);
});
