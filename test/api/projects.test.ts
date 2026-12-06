import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import {
	eventKinds,
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

test("a created project is answered and listed", async () => {
	const portal = new Portal();

	const created = await portal.post("/projects", {
		key: "AP",
		name: "Agents Portal",
	});

	const agentsPortal = { key: "AP", name: "Agents Portal" };
	assert.deepEqual(created, { status: 200, body: { project: agentsPortal } });
	assert.deepEqual((await portal.get("/projects")).body, {
		projects: [agentsPortal],
	});
});

test("a project is created by an API caller", async () => {
	const portal = new Portal();

	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/events");
	assert.deepEqual(body.events[0].actor, { kind: "api" });
});

test("a project key that is not 2 to 10 capital letters and digits is refused", async () => {
	const portal = new Portal();

	for (const key of ["A", "ap", "1AP", "ABCDEFGHIJK", "A-P"]) {
		const answer = await portal.post("/projects", { key, name: "A name" });

		assert.equal(answer.status, 400, key);
		assert.match(answer.body.refusal, /"key"/);
	}
});

test("a project key of 10 capital letters and digits is let in", async () => {
	const portal = new Portal();

	const answer = await portal.post("/projects", {
		key: "A123456789",
		name: "A name",
	});

	assert.equal(answer.status, 200);
});

test("a project key that is taken is refused by the rule of the record", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects", { key: "AP", name: "Again" });

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /key AP is taken/);
});

test("a project that does not exist is answered with the projects that exist", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.get("/projects/ZZ");

	assert.equal(answer.status, 404);
	assert.deepEqual(answer.body.projects, [
		{ key: "AP", name: "Agents Portal" },
	]);
});

test("a project is answered with counts of its work items by status", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(
		[body.project, body.counts],
		[
			{ key: "AP", name: "Agents Portal" },
			{ open: 1, started: 1, done: 0, archived: 0 },
		],
	);
});

test("the briefing is read without opening a session", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/briefing");

	assert.deepEqual(
		answer.body.briefing.openItems.map((item: { id: string }) => item.id),
		["AP-1", "AP-2"],
	);
	assert.equal(
		(await portal.get("/projects/AP/sessions")).body.sessions.length,
		2,
	);
});

test("handoffs are listed newest first", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const answer = await portal.get("/projects/AP/handoffs");

	assert.deepEqual(
		answer.body.handoffs.map((handoff: { session: number }) => handoff.session),
		[2, 1],
	);
});

test("the log is read whole, oldest first, with its times as ISO text", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.get("/projects/AP/events");

	assert.deepEqual(answer.body.events, [
		{
			sequence: 1,
			at: noon.toString(),
			project: "AP",
			actor: { kind: "api" },
			kind: "project-created",
			details: { name: "Agents Portal" },
		},
	]);
});

test("the log is read from a given time on", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.get(
		`/projects/AP/events?from=${noon.add({ minutes: 5 }).toString()}`,
	);

	assert.deepEqual(
		answer.body.events.map((event: { kind: string }) => event.kind),
		["session-seen", "item-claimed"],
	);
});

test("a time to read the log from that is not ISO text is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/events?from=yesterday");

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"from"/);
});

test("the log of a project that does not exist is refused", async () => {
	const portal = new Portal();

	const answer = await portal.get("/projects/ZZ/events");

	assert.equal(answer.status, 404);
	assert.deepEqual(answer.body.projects, []);
});

test("the log of one project leaves out the events of another", async () => {
	const portal = await portalWithTwoSessions();

	assert.deepEqual(await eventKinds(portal, "XY"), [
		"project-created",
		"item-created",
	]);
});

// Where a project stands, as GET /projects/{project} answers it.
async function standing(portal: Portal) {
	return (await portal.get("/projects/AP")).body;
}

function ids(items: readonly { id: string }[]): string[] {
	return items.map(({ id }) => id);
}

test("where a project stands is answered as of the time of the answer", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const { asOf } = await standing(portal);

	assert.equal(asOf, noon.add({ minutes: 3 }).toString());
});

test("the live sessions come oldest first, with the work item a session holds and since when", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(2);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	const { sessions } = await standing(portal);

	assert.deepEqual(
		sessions.map(({ session, item, heldSince }: LiveSession) => [
			session.number,
			item?.title,
			heldSince,
		]),
		[
			[1, undefined, undefined],
			[2, "The first task", noon.add({ minutes: 2 }).toString()],
		],
	);
});

test("a live session that holds nothing has no item and no time it was held since", async () => {
	const portal = await portalWithTwoSessions();

	const { sessions } = await standing(portal);

	assert.deepEqual(Object.keys(sessions[0]), ["session"]);
});

test("a session found dead is among the dead sessions, with the short form of its work item", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(40);

	const { sessions, deadSessions } = await standing(portal);

	assert.deepEqual(
		[sessions, deadSessions],
		[
			[],
			[
				{
					session: 1,
					lastSignOfLife: noon.toString(),
					item: { id: "AP-1", kind: "task", title: "The first task" },
				},
				{ session: 2, lastSignOfLife: noon.toString() },
			],
		],
	);
});

test("a project with no handoff answers no last handoff, not an empty one", async () => {
	const portal = await portalWithTwoSessions();

	const body = await standing(portal);

	assert.equal("lastHandoff" in body, false);
});

test("the last handoff is answered whole", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const { lastHandoff } = await standing(portal);

	const { done, left, learned } = handoffSections();
	assert.deepEqual(lastHandoff, {
		session: 2,
		done,
		left,
		learned,
		at: noon.add({ minutes: 5 }).toString(),
	});
});

test("a started work item names the session that holds it, and one not held names none", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const { startedItems } = await standing(portal);

	assert.deepEqual(startedItems, [
		{ id: "AP-1", kind: "task", title: "The first task" },
		{ id: "AP-2", kind: "task", title: "The second task", heldBy: 1 },
	]);
});

test("every open work item is answered, in their order, not cut short as in the briefing", async () => {
	const portal = await portalWithTwoSessions();
	for (let number = 3; number <= 12; number++) {
		await portal.post("/projects/AP/items", task(`Task ${number}`));
	}

	const { openItems } = await standing(portal);

	assert.deepEqual(
		ids(openItems),
		Array.from({ length: 12 }, (_, index) => `AP-${index + 1}`),
	);
	assert.deepEqual(Object.keys(openItems[0]), ["id", "kind", "title"]);
});

test("a work item marked done is answered as recently done, with when", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const { recentlyDone } = await standing(portal);

	assert.deepEqual(recentlyDone, [
		{
			id: "AP-1",
			kind: "task",
			title: "The first task",
			doneAt: noon.add({ minutes: 5 }).toString(),
		},
	]);
});

test("only the last ten work items marked done are answered, newest first", async () => {
	const portal = await portalWithTwoSessions();
	for (let number = 3; number <= 12; number++) {
		await portal.post("/projects/AP/items", task(`Task ${number}`));
	}
	for (let number = 1; number <= 12; number++) {
		await portal.post(`/projects/AP/items/AP-${number}/claim`, { session: 1 });
		await portal.post(`/projects/AP/items/AP-${number}/finish`, {
			session: 1,
		});
	}

	const { recentlyDone } = await standing(portal);

	assert.deepEqual(
		ids(recentlyDone),
		Array.from({ length: 10 }, (_, index) => `AP-${12 - index}`),
	);
});

test("only the last twenty sessions are answered, newest first by number", async () => {
	const portal = await portalWithTwoSessions();
	for (let number = 3; number <= 22; number++) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}

	const { recentSessions } = await standing(portal);

	assert.deepEqual(
		recentSessions.map(({ session }: RecentSession) => session.number),
		Array.from({ length: 20 }, (_, index) => 22 - index),
	);
});

test("a recent session none of whose runs reported has no usage and no last report", async () => {
	const portal = await portalWithTwoSessions();

	const { recentSessions } = await standing(portal);

	assert.deepEqual(recentSessions[0], {
		session: (await portal.get("/projects/AP/sessions/2")).body.session,
		usage: [],
		time: { workingMs: 0, waitingMs: 0, unassignedWorkingMs: 0 },
	});
});

test("a recent session has the usage, the time and the last report of its runs, as on its own address", async () => {
	const portal = await portalWithReports();

	const { recentSessions } = await standing(portal);

	const { session, runs, time } = (await portal.get("/projects/AP/sessions/1"))
		.body;
	assert.deepEqual(recentSessions[0], {
		session,
		usage: runs[0].usage,
		time,
		lastReportAt: runs[0].lastReportAt,
	});
});

// Session 1 of AP, led by the Claude Code session of the batches, with two
// model requests reported at minute 3.
async function portalWithReports(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(3);
	await portal.postLogs(
		batchOf(
			apiRequest(noon.add({ minutes: 1 })),
			apiRequest(noon.add({ minutes: 2 })),
		),
	);
	return portal;
}

type LiveSession = {
	readonly session: { readonly number: number };
	readonly item?: { readonly title: string };
	readonly heldSince?: string;
};

type RecentSession = { readonly session: { readonly number: number } };
