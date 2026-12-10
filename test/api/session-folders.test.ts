import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections, Portal } from "./portal.ts";

const FOLDER = "/home/me/agents portal-ui/";

const REFUSED_FOLDERS = [
	"",
	" ",
	"src",
	"C:/Users/me",
	"/a\nb",
	"/a\rb",
	"/home/me/x\n",
];

// A portal with the project AP and nothing in it.
async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

// The same, with session 1, which took the lead in the folder given.
async function portalWithLeadIn(folder: string): Promise<Portal> {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/lead", { agent: "Claude Code", folder });
	return portal;
}

test("a session is read with the folder it gave at its lead, as it was given", async () => {
	const portal = await portalWithLeadIn(FOLDER);

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.equal(body.session.folder, FOLDER);
});

test("a session that has handed off is read with the folder it gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.equal(body.session.state, "ended");
	assert.equal(body.session.folder, FOLDER);
});

test("the sessions of a project are listed with the folder each gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		folder: "/home/me/agents-portal",
	});

	const { body } = await portal.get("/projects/AP/sessions");

	assert.deepEqual(
		body.sessions.map(({ folder }: { folder: string }) => folder),
		[FOLDER, "/home/me/agents-portal"],
	);
});

test("a session that gave no folder is read with no folder", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.equal("folder" in body.session, false);
});

test("a session that gave no folder is listed with no folder", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const { body } = await portal.get("/projects/AP/sessions");

	assert.equal("folder" in body.sessions[0], false);
});

for (const folder of REFUSED_FOLDERS) {
	test(`a lead with the folder ${JSON.stringify(folder)} is refused, and opens no session`, async () => {
		const portal = await portalWithProject();
		const eventsBefore = (await portal.get("/projects/AP/events")).body.events;

		const answer = await portal.post("/projects/AP/lead", {
			agent: "Claude Code",
			folder,
		});

		assert.equal(answer.status, 400);
		assert.match(
			answer.body.refusal,
			/"folder": a folder is a whole path that starts with \/, on one line/,
		);
		assert.deepEqual(
			(await portal.get("/projects/AP/sessions")).body.sessions,
			[],
		);
		assert.deepEqual(
			(await portal.get("/projects/AP/events")).body.events,
			eventsBefore,
		);
	});
}

test("a live session on the Activity page's answer has the folder it gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);

	const { body } = await portal.get("/projects/AP/activity");

	assert.equal(body.sessions[0].session.folder, FOLDER);
});

test("a live session on the timeline's answer has the folder it gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);

	const { body } = await portal.get("/projects/AP/timeline");

	assert.equal(body.sessions[0].session.folder, FOLDER);
});

test("a live session on the Project page's answer has the folder it gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);

	const { body } = await portal.get("/projects/AP");

	assert.equal(body.sessions[0].session.folder, FOLDER);
});

test("a recent session on the Project page's answer has the folder it gave", async () => {
	const portal = await portalWithLeadIn(FOLDER);

	const { body } = await portal.get("/projects/AP");

	assert.equal(body.recentSessions[0].session.folder, FOLDER);
});
