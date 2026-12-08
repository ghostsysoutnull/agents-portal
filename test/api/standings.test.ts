import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import {
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

function defect(title: string) {
	return { kind: "defect", title, description: "" };
}

// The standing of one project in the answer of /standings.
async function standingOf(portal: Portal, key: string) {
	const { body } = await portal.get("/standings");
	return body.projects.find((project: { key: string }) => project.key === key);
}

async function finishBySessionOne(
	portal: Portal,
	item: string,
	cause?: string,
): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
	await portal.post(`/projects/AP/items/${item}/finish`, {
		session: 1,
		...(cause === undefined ? {} : { cause }),
	});
}

test("the standings of a portal with no project list none, as of the clock's time", async () => {
	const portal = new Portal();
	portal.atMinute(3);

	const { status, body } = await portal.get("/standings");

	assert.equal(status, 200);
	assert.deepEqual(body, { asOf: "2026-12-04T12:03:00Z", projects: [] });
});

test("the standings list the projects in the order they were created, each with its key and name", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/standings");

	assert.deepEqual(
		body.projects.map(({ key, name }: { key: string; name: string }) => [
			key,
			name,
		]),
		[
			["XY", "Another project"],
			["AP", "Agents Portal"],
		],
	);
});

test("a project with nothing in it stands at none of anything, with no last handoff", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const standing = await standingOf(portal, "AP");

	assert.deepEqual(standing, {
		key: "AP",
		name: "Agents Portal",
		counts: { open: 0, started: 0, done: 0 },
		openDefects: 0,
		liveSessions: 0,
	});
});

test("the work items are counted by status, the archived left out", async () => {
	const portal = await portalWithTwoSessions();
	for (const title of ["Third", "Fourth", "Fifth"]) {
		await portal.post("/projects/AP/items", task(title));
	}
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await finishBySessionOne(portal, "AP-2");
	await portal.post("/projects/AP/items/AP-3/archive", {});

	const standing = await standingOf(portal, "AP");

	assert.deepEqual(standing.counts, { open: 2, started: 1, done: 1 });
});

test("a project whose work items are all archived stands as one with none", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("A task"));
	await portal.post("/projects/AP/items/AP-1/archive", {});

	const standing = await standingOf(portal, "AP");

	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 0 });
});

test("an open and a started defect are open defects; a done and an archived one, and a task, are not", async () => {
	const portal = await portalWithTwoSessions();
	for (const title of ["Open", "Started", "Done", "Archived"]) {
		await portal.post("/projects/AP/items", defect(title));
	}
	await portal.post("/projects/AP/items/AP-4/claim", { session: 2 });
	await finishBySessionOne(portal, "AP-5", "unknown");
	await portal.post("/projects/AP/items/AP-6/archive", {});

	const standing = await standingOf(portal, "AP");

	assert.equal(standing.openDefects, 2);
});

test("a defect brought back is an open defect again", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", defect("Brought back"));
	await portal.post("/projects/AP/items/AP-3/archive", {});
	await portal.post("/projects/AP/items/AP-3/restore", {});

	const standing = await standingOf(portal, "AP");

	assert.equal(standing.openDefects, 1);
});

test("the open defects of another project are not counted", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/XY/items", defect("A defect of XY"));

	const standing = await standingOf(portal, "AP");

	assert.equal(standing.openDefects, 0);
});

test("a session found dead and one that handed off are not live sessions", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(40);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const standing = await standingOf(portal, "AP");

	assert.equal(standing.liveSessions, 1);
});

test("the live sessions are counted, each once", async () => {
	const portal = await portalWithTwoSessions();

	const standing = await standingOf(portal, "AP");

	assert.equal(standing.liveSessions, 2);
});

test("the live sessions of another project are not counted", async () => {
	const portal = await portalWithTwoSessions();

	const standing = await standingOf(portal, "XY");

	assert.equal(standing.liveSessions, 0);
});

test("the last handoff is the newest one, with the session that made it and when", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const standing = await standingOf(portal, "AP");

	assert.deepEqual(standing.lastHandoff, {
		session: 2,
		at: "2026-12-04T12:05:00Z",
	});
});

test("a handoff of one project is not the last handoff of another", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const standing = await standingOf(portal, "XY");

	assert.equal("lastHandoff" in standing, false);
});

test("the list of projects still answers each project with its key and name alone", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects");

	assert.deepEqual(body, {
		projects: [
			{ key: "AP", name: "Agents Portal" },
			{ key: "XY", name: "Another project" },
		],
	});
});

// A part of the record that refuses every call, to show that an address does
// not ask it.
function refusing<Part extends object>(name: string): Part {
	return new Proxy({} as Part, {
		get: () => {
			throw new Error(`The standings asked the record's ${name}.`);
		},
	});
}

test("the standings read neither the briefing, the claims, the slices, the epics, the commits nor the recent sessions", async () => {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	const api = { kind: "api" } as const;
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	const narrowRecord: PortalRecord = {
		...record,
		briefings: refusing("briefings"),
		claims: refusing("claims"),
		sliceStandings: refusing("sliceStandings"),
		epicStandings: refusing("epicStandings"),
		commits: refusing("commits"),
		recentSessions: refusing("recentSessions"),
	};
	const app = assembleApp({
		record: narrowRecord,
		allowedHosts: ["127.0.0.1:4270"],
		clock: { now: () => noon },
		timeZone: "UTC",
		output: { print: () => {} },
	});

	const response = await app.request("http://127.0.0.1:4270/api/standings");

	assert.equal(response.status, 200);
});
