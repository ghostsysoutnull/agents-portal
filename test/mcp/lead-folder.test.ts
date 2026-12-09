import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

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

async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

test("a lead with a folder opens a session read with that folder, as it was given", async () => {
	const portal = await portalWithProject();

	await new McpClient(portal).call("lead", {
		agent: "Claude Code",
		folder: FOLDER,
	});

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.folder, FOLDER);
});

test("a lead with no folder opens a session with no folder", async () => {
	const portal = await portalWithProject();

	await new McpClient(portal).call("lead", { agent: "Claude Code" });

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal("folder" in body.session, false);
});

for (const folder of REFUSED_FOLDERS) {
	test(`a lead with the folder ${JSON.stringify(folder)} is refused with the portal's one line, and opens no session`, async () => {
		const portal = await portalWithProject();

		const answer = await new McpClient(portal).call("lead", {
			agent: "Claude Code",
			folder,
		});

		assert.equal(answer.isError, true);
		assert.equal(
			answer.text,
			'The input does not fit at "folder": a folder is a whole path that starts with /, on one line. Fix it and call again.',
		);
		const { body } = await portal.get("/projects/AP/sessions");
		assert.deepEqual(body.sessions, []);
	});
}
