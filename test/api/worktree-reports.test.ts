import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, handoffSections, Portal } from "./portal.ts";

const MADE = {
	what: "made",
	name: "ui",
	branch: "ui",
	folder: "/home/me/agents-portal-ui",
	head: "abcdef1",
	steps: "ran",
};

const BROUGHT_UP_TO_DATE = {
	what: "brought-up-to-date",
	name: "ui",
	branch: "ui",
	from: "abcdef1",
	to: "1234567890abcdef1234567890abcdef12345678",
	steps: "failed",
};

const REMOVED = { what: "removed", name: "ui", branch: "ui", head: "1234567" };

const REPORTS = "/projects/AP/worktrees/reports";

// A portal with the projects AP and XY, and the sessions 1 and 2 of AP, of
// which 2 has handed off.
async function scene() {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	return portal;
}

// The worktree events of a project, oldest first, each with its kind, its
// details and who did it.
async function worktreeEventsOf(portal: Portal, project = "AP") {
	const { body } = await portal.get(`/projects/${project}/events`);
	return body.events
		.filter(({ kind }: { kind: string }) => kind.startsWith("worktree-"))
		.map(({ kind, details, actor }: Record<string, unknown>) => ({
			kind,
			details,
			actor,
		}));
}

for (const [kind, report] of [
	["worktree-made", MADE],
	["worktree-brought-up-to-date", BROUGHT_UP_TO_DATE],
	["worktree-removed", REMOVED],
] as const) {
	test(`a report of ${report.what} adds ${kind} with its fields and where as terminal, and answers them`, async () => {
		const portal = await scene();
		const { what, ...fields } = report;
		const recorded = { ...fields, where: "terminal" };

		const answer = await portal.post(REPORTS, report);

		assert.deepEqual(answer, {
			status: 200,
			body: { report: { what, ...recorded } },
		});
		assert.deepEqual(await worktreeEventsOf(portal), [
			{ kind, details: recorded, actor: { kind: "api" } },
		]);
	});
}

test("a report that names a live session is the session's, and its sign of life", async () => {
	const portal = await scene();

	const answer = await portal.post(REPORTS, { ...MADE, session: 1 });

	assert.equal(answer.status, 200);
	const [made] = await worktreeEventsOf(portal);
	assert.deepEqual(made.actor, { kind: "session", session: 1 });
	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"session-seen",
		"worktree-made",
	]);
});

test("a report that names a dead session is accepted, and is its sign of life", async () => {
	const portal = await scene();
	portal.atMinute(31);
	const before = await portal.get("/projects/AP/sessions/1");

	const answer = await portal.post(REPORTS, { ...REMOVED, session: 1 });

	const after = await portal.get("/projects/AP/sessions/1");
	assert.equal(answer.status, 200);
	assert.deepEqual(
		[before.body.session.state, after.body.session.state],
		["dead", "live"],
	);
	assert.deepEqual((await worktreeEventsOf(portal))[0].actor, {
		kind: "session",
		session: 1,
	});
});

test("the same report in another project is recorded there alone", async () => {
	const portal = await scene();

	await portal.post("/projects/XY/worktrees/reports", MADE);

	assert.equal((await worktreeEventsOf(portal, "XY")).length, 1);
	assert.deepEqual(await worktreeEventsOf(portal, "AP"), []);
});

for (const [why, body, field] of [
	["with no what", { ...MADE, what: undefined }, "what"],
	["with an unknown what", { ...MADE, what: "moved" }, "what"],
	["with where", { ...MADE, where: "page" }, "the input"],
	[
		"with a field its kind does not hold",
		{ ...REMOVED, steps: "ran" },
		"the input",
	],
	["with a field missing", { ...MADE, head: undefined }, "head"],
	["with a name in capitals", { ...MADE, name: "UI" }, "name"],
	["with a name of 41 characters", { ...MADE, name: "a".repeat(41) }, "name"],
	["with a name of white space alone", { ...MADE, name: " " }, "name"],
	["with an empty branch", { ...MADE, branch: "" }, "branch"],
	[
		"with a branch of 251 characters",
		{ ...MADE, branch: "b".repeat(251) },
		"branch",
	],
	[
		"with a branch that ends in a line break",
		{ ...MADE, branch: "ui\n" },
		"branch",
	],
	["with a branch with a NUL character", { ...MADE, branch: "u\0i" }, "branch"],
	["with a folder that is no whole path", { ...MADE, folder: "ui" }, "folder"],
	["with a head of 6 characters", { ...MADE, head: "abcdef" }, "head"],
	["with a head of 41 characters", { ...MADE, head: "a".repeat(41) }, "head"],
	["with a head in capitals", { ...MADE, head: "ABCDEF1" }, "head"],
	[
		"with a from that is no commit",
		{ ...BROUGHT_UP_TO_DATE, from: "nothing" },
		"from",
	],
	["with a to that is no commit", { ...BROUGHT_UP_TO_DATE, to: "" }, "to"],
	["with unknown steps", { ...MADE, steps: "skipped" }, "steps"],
	["with a session of 0", { ...MADE, session: 0 }, "session"],
] as const) {
	test(`a report ${why} is refused with 400, and adds no event`, async () => {
		const portal = await scene();
		const kindsBefore = await eventKinds(portal, "AP");

		const answer = await portal.post(REPORTS, body);

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, new RegExp(`"${field}"|${field}`));
		assert.deepEqual(await eventKinds(portal, "AP"), kindsBefore);
	});
}

test("an unknown project, an unknown session and an ended one are refused in that order, and add no event", async () => {
	const portal = await scene();
	const kindsBefore = await eventKinds(portal, "AP");

	const answers = [
		await portal.post("/projects/ZZ/worktrees/reports", {
			...MADE,
			session: 9,
		}),
		await portal.post(REPORTS, { ...MADE, session: 9 }),
		await portal.post(REPORTS, { ...MADE, session: 2 }),
	];

	assert.deepEqual(
		answers.map(({ status }) => status),
		[404, 404, 409],
	);
	assert.match(answers[0]?.body.refusal, /ZZ/);
	assert.match(
		answers[2]?.body.refusal,
		/^Session 2 in project AP has handed off/,
	);
	assert.deepEqual(await eventKinds(portal, "AP"), kindsBefore);
});

test("a session that exists in another project alone is unknown here: 404, and no event", async () => {
	const portal = await scene();
	for (let opened = 0; opened < 3; opened += 1) {
		await portal.post("/projects/XY/lead", { agent: "Claude Code" });
	}
	const kindsBefore = await eventKinds(portal, "AP");

	const answer = await portal.post(REPORTS, { ...MADE, session: 3 });

	assert.equal(answer.status, 404);
	assert.deepEqual(await eventKinds(portal, "AP"), kindsBefore);
});

test("a body that does not fit is refused before an unknown project", async () => {
	const portal = await scene();

	const answer = await portal.post("/projects/ZZ/worktrees/reports", {
		...MADE,
		steps: "skipped",
	});

	assert.equal(answer.status, 400);
});

test("each report stands in the Activity page's feed, with its worktree, its steps and where", async () => {
	const portal = await scene();
	await portal.post(REPORTS, { ...MADE, session: 1 });
	await portal.post(REPORTS, BROUGHT_UP_TO_DATE);
	await portal.post(REPORTS, REMOVED);

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed.slice(0, 3), [
		{
			at: "2026-12-04T12:00:00Z",
			what: "worktree-removed",
			worktree: "ui",
			where: "terminal",
		},
		{
			at: "2026-12-04T12:00:00Z",
			what: "worktree-brought-up-to-date",
			worktree: "ui",
			steps: "failed",
			where: "terminal",
		},
		{
			at: "2026-12-04T12:00:00Z",
			what: "worktree-made",
			session: 1,
			worktree: "ui",
			steps: "ran",
			where: "terminal",
		},
	]);
});
