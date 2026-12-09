import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, Portal } from "./portal.ts";

test("lead refuses a folder with a NUL character with 400, and opens no session", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		folder: "/home/me/a\0b",
	});

	assert.deepEqual(answer, {
		status: 400,
		body: {
			refusal:
				'The input does not fit at "folder": a folder has no NUL character. Fix it and call again.',
		},
	});
	assert.deepEqual(await eventKinds(portal, "AP"), ["project-created"]);
});
