import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const bySessionOne = { kind: "session", session: 1 };

// The portal measures each call of a tool, for its session. It is no sign of
// life.
const MEASURED = { kind: "tool-call-measured", actor: bySessionOne };

// The events of AP, as kind and actor.
async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({ kind, actor }: { kind: string; actor: object }) => ({ kind, actor }),
	);
}

async function eventsAfter(
	portal: Portal,
	before: readonly object[],
): Promise<object[]> {
	return (await eventsOf(portal)).slice(before.length);
}

async function manage(portal: Portal, args: object) {
	return new McpClient(portal).call("manage", { session: 1, ...args });
}

// The portal of portalWithTwoSessions, with AP-3 a defect done with the cause
// AP-1 and AP-4 a task that session 2 holds.
async function portalWithDefectAndClaim(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});
	await portal.post("/projects/AP/items", {
		kind: "task",
		title: "A held task",
		description: "",
		session: 2,
		claim: true,
	});
	return portal;
}

// Each action's line

const LINES: ReadonlyArray<{
	readonly action: string;
	readonly fields: object;
	readonly line: string;
}> = [
	{
		action: "create",
		fields: { kind: "task", title: "A new task", description: "" },
		line: "Created AP-5.",
	},
	{
		action: "edit",
		fields: { item: "AP-1", title: "A title" },
		line: "Edited AP-1.",
	},
	{
		action: "note",
		fields: { item: "AP-1", text: "Where it stands." },
		line: "Added a note to AP-1.",
	},
	{
		action: "order",
		fields: { items: ["AP-2", "AP-1"] },
		line: "Put 2 work items first in the open work.",
	},
	{
		action: "order",
		fields: { items: ["AP-2"] },
		line: "Put 1 work item first in the open work.",
	},
	{
		action: "order",
		fields: { items: [] },
		line: "Put 0 work items first in the open work.",
	},
	{ action: "archive", fields: { item: "AP-2" }, line: "Archived AP-2." },
	{
		action: "restore",
		fields: { item: "AP-2" },
		line: "Brought AP-2 back.",
	},
	{
		action: "cause",
		fields: { item: "AP-3", cause: "AP-2" },
		line: "Recorded AP-2 as the cause of AP-3.",
	},
	{ action: "release", fields: { item: "AP-4" }, line: "Released AP-4." },
];

for (const { action, fields, line } of LINES) {
	test(`${action} with ${JSON.stringify(fields)} answers "${line}"`, async () => {
		const portal = await portalWithDefectAndClaim();

		const answer = await manage(portal, { action, ...fields });

		assert.deepEqual(answer, { text: line, isError: false });
	});
}

test("each action is recorded as the session's, after its sign of life", async () => {
	const portal = await portalWithDefectAndClaim();
	const before = await eventsOf(portal);

	await manage(portal, { action: "release", item: "AP-4" });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-released", actor: bySessionOne },
		MEASURED,
	]);
});

test("a work item created by manage is not claimed", async () => {
	const portal = await portalWithDefectAndClaim();

	await manage(portal, {
		action: "create",
		kind: "defect",
		title: "Goes wrong",
		description: "",
	});

	const { body } = await portal.get("/projects/AP/items/AP-5");
	assert.equal(body.item.kind, "defect");
	assert.equal(body.item.status, "open");
});

test("a cause recorded by manage is the defect's cause", async () => {
	const portal = await portalWithDefectAndClaim();

	await manage(portal, { action: "cause", item: "AP-3", cause: "AP-2" });

	const { body } = await portal.get("/projects/AP/items/AP-3");
	assert.equal(body.item.cause, "AP-2");
});

// An action that changes nothing answers its line all the same

test("archive of an archived work item answers its line", async () => {
	const portal = await portalWithDefectAndClaim();
	await portal.post("/projects/AP/items/AP-2/archive", {});

	const answer = await manage(portal, { action: "archive", item: "AP-2" });

	assert.deepEqual(answer, { text: "Archived AP-2.", isError: false });
});

test("restore of a work item that is not archived answers its line", async () => {
	const portal = await portalWithDefectAndClaim();

	const answer = await manage(portal, { action: "restore", item: "AP-1" });

	assert.deepEqual(answer, { text: "Brought AP-1 back.", isError: false });
});

test("cause with the cause the defect has answers its line", async () => {
	const portal = await portalWithDefectAndClaim();

	const answer = await manage(portal, {
		action: "cause",
		item: "AP-3",
		cause: "AP-1",
	});

	assert.deepEqual(answer, {
		text: "Recorded AP-1 as the cause of AP-3.",
		isError: false,
	});
});

// What is refused before any call of the API

test("an unknown action is refused with the list of actions, and is no sign of life", async () => {
	const portal = await portalWithDefectAndClaim();
	const before = await eventsOf(portal);

	const answer = await manage(portal, { action: "x" });

	assert.deepEqual(answer, {
		text: 'No action "x": the actions are create, edit, note, order, archive, restore, cause and release.',
		isError: true,
	});
	assert.deepEqual(await eventsAfter(portal, before), [MEASURED]);
});

const ACTIONS_ON_A_WORK_ITEM = [
	"edit",
	"note",
	"archive",
	"restore",
	"cause",
	"release",
];

const MISSING_ITEMS: ReadonlyArray<readonly [string, object]> = [
	["without an item", {}],
	["with an empty item", { item: "" }],
];

for (const action of ACTIONS_ON_A_WORK_ITEM) {
	for (const [what, fields] of MISSING_ITEMS) {
		test(`${action} ${what} is refused, and is no sign of life`, async () => {
			const portal = await portalWithDefectAndClaim();
			const before = await eventsOf(portal);

			const answer = await manage(portal, { action, ...fields });

			assert.deepEqual(answer, {
				text: `The action ${action} needs "item": the id of the work item.`,
				isError: true,
			});
			assert.deepEqual(await eventsAfter(portal, before), [MEASURED]);
		});
	}
}

// What the address refuses

test("a refusal of the address is the tool's refusal, REST's one line", async () => {
	const portal = await portalWithDefectAndClaim();

	const answer = await manage(portal, { action: "release", item: "AP-1" });

	assert.deepEqual(answer, {
		text: "Work item AP-1 is held by no session: there is no claim to release.",
		isError: true,
	});
});

test("a field the action lacks is left out of the body, for the address to refuse", async () => {
	const portal = await portalWithDefectAndClaim();

	const answer = await manage(portal, { action: "cause", item: "AP-3" });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The input does not fit at "cause"/);
});

test("a field of another action is not sent", async () => {
	const portal = await portalWithDefectAndClaim();

	const answer = await manage(portal, {
		action: "edit",
		item: "AP-1",
		text: "A note's text.",
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /an edit names at least one of title/);
});

test("a session that came back is told so in the first line", async () => {
	const portal = await portalWithDefectAndClaim();
	portal.atMinute(31);

	const answer = await manage(portal, { action: "archive", item: "AP-2" });

	assert.deepEqual(answer, {
		text: "This session was taken for dead and is live again.\nArchived AP-2.",
		isError: false,
	});
});

// The descriptions of the fields that take a text

test("the fields that take a text say their shape, title and description as claim says them", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).send({ method: "tools/list" });

	const properties = Object.fromEntries(
		answer.body.result.tools.map(
			(tool: { name: string; inputSchema: { properties: object } }) => [
				tool.name,
				tool.inputSchema.properties,
			],
		),
	);
	const { manage: ofManage, claim: ofClaim } = properties;
	assert.equal(
		ofManage.title.description,
		"For create and edit: what it is, or for a defect what goes wrong, in a human's words, on one line.",
	);
	assert.equal(
		ofManage.description.description,
		ofClaim.description.description.replace(
			"For a new work item",
			"For create and edit",
		),
	);
	assert.equal(
		ofManage.text.description,
		"For note: where the work item stands in one sentence, or a first line and then the parts `Done so far:`, `Next:`, `Watch out:`, `More:`.",
	);
});
