import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

const ITEM_OR_TEXT =
	"Give `item` to read a work item, or `text` to search, and not both.";

const NARROWING_WITH_TEXT =
	"`kind` and `status` narrow a search: give them with `text`.";

async function lookUp(portal: Portal, args: object) {
	return new McpClient(portal).call("look_up", { session: 1, ...args });
}

// Session 1 claimed AP-1 at noon and has been silent since.
async function portalWithSession1Dead(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	return portal;
}

async function sessionOf(portal: Portal, session: number) {
	const { body } = await portal.get(`/projects/AP/sessions/${session}`);
	return body;
}

test("look_up says what it does and what each field is for", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).send({ method: "tools/list" });

	const tool = answer.body.result.tools.find(
		({ name }: { name: string }) => name === "look_up",
	);
	const fields = Object.fromEntries(
		Object.entries(tool.inputSchema.properties).map(([field, schema]) => [
			field,
			(schema as { description: string }).description,
		]),
	);
	assert.equal(
		tool.description,
		"Read a work item's detail by id, or search the project by text.",
	);
	assert.deepEqual(fields, {
		session: "Your session number",
		item: "Work item id, to read one work item",
		text: "Words to search for, in place of item: finds the work items, notes and handoffs with a line that holds every word",
		kind: "With text: only work items of this kind",
		status: "With text: only work items of this status",
	});
});

test("look_up with both item and text is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, { item: "AP-1", text: "task" });

	assert.deepEqual(answer, { text: ITEM_OR_TEXT, isError: true });
});

test("look_up with neither item nor text is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, {});

	assert.deepEqual(answer, { text: ITEM_OR_TEXT, isError: true });
});

test("look_up with item and a kind or a status is refused", async () => {
	const portal = await portalWithTwoSessions();

	for (const narrowing of [{ kind: "task" }, { status: "open" }]) {
		const answer = await lookUp(portal, { item: "AP-1", ...narrowing });

		assert.deepEqual(answer, { text: NARROWING_WITH_TEXT, isError: true });
	}
});

test("look_up with item, text and a kind is refused for item and text first", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, {
		item: "AP-1",
		text: "task",
		kind: "task",
	});

	assert.equal(answer.text, ITEM_OR_TEXT);
});

test("the tool's own refusal is measured, and is no sign of life of a dead session", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await lookUp(portal, { item: "AP-1", text: "task" });

	assert.deepEqual(answer, { text: ITEM_OR_TEXT, isError: true });
	const { session, overhead } = await sessionOf(portal, 1);
	assert.equal(session.state, "dead");
	assert.equal(overhead.calls, 1);
});

test("an input that does not fit is refused before the tool's own refusals", async () => {
	const portal = await portalWithTwoSessions();

	for (const args of [
		{ item: "AP-1", text: "task", kind: "chore" },
		{ item: "AP-1", status: "held" },
		{ item: "", text: "task" },
		{ text: "" },
	]) {
		const answer = await lookUp(portal, args);

		assert.equal(answer.isError, true);
		assert.notEqual(answer.text, ITEM_OR_TEXT);
		assert.notEqual(answer.text, NARROWING_WITH_TEXT);
		assert.match(answer.text, /validation/i);
	}
});

test("a text with no word is passed to the address and refused with its line", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, { text: " \t " });

	assert.deepEqual(answer, {
		text: 'The input does not fit at "text": a search text has at least one word. Fix it and call again.',
		isError: true,
	});
});

test("a text with no word beside an item is refused for item and text", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, { item: "AP-1", text: " " });

	assert.equal(answer.text, ITEM_OR_TEXT);
});

test("look_up with text answers the section Matches, a work item's line naming where it matched", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "An empty part reads nothing",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/note", {
		text: "First line.\n  Seen by a reviewer  ",
	});

	const answer = await lookUp(portal, { text: "reviewer seen" });

	assert.deepEqual(answer, {
		text: [
			"Matches:",
			"- AP-3 defect, started: An empty part reads nothing | note: Seen by a reviewer",
		].join("\n"),
		isError: false,
	});
});

test("a match in the title ends after the title", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, { text: "first" });

	assert.equal(answer.text, "Matches:\n- AP-1 task, open: The first task");
});

test("a handoff's line names its session and its time", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		left: "- Done.\n- Next: the human chooses.",
	});

	const answer = await lookUp(portal, { text: "human" });

	assert.equal(
		answer.text,
		"Matches:\n- handoff of session 2, at 2026-12-04T12:00:00Z | left: - Next: the human chooses.",
	);
});

test("the text reaches the search as it is written, signs of a query included", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("C++ & 100% a+b #x=1"));
	const match = "Matches:\n- AP-3 task, open: C++ & 100% a+b #x=1";

	for (const text of ["C++", "&", "100%", "a+b", "#x=1"]) {
		const answer = await lookUp(portal, { text });

		assert.equal(answer.text, match, text);
	}
	assert.equal((await lookUp(portal, { text: "%20" })).text, "Matches: none");
});

test("a search that finds nothing says Matches: none", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await lookUp(portal, { text: "zebra" });

	assert.deepEqual(answer, { text: "Matches: none", isError: false });
});

test("the last line says how many matches are not shown", async () => {
	const portal = await portalWithTwoSessions();
	for (let created = 1; created <= 22; created++) {
		await portal.post("/projects/AP/items", task(`Page ${created}`));
	}

	const answer = await lookUp(portal, { text: "page" });

	const lines = answer.text.split("\n");
	assert.equal(lines.length, 22);
	assert.equal(lines[20], "- AP-22 task, open: Page 20");
	assert.equal(lines[21], "- and 2 more: narrow the search");
});

test("look_up passes kind and status to the search", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A task is lost",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A task is late",
		description: "",
	});

	const answer = await lookUp(portal, {
		text: "task",
		kind: "defect",
		status: "open",
	});

	assert.equal(answer.text, "Matches:\n- AP-4 defect, open: A task is late");
});

test("a search by look_up is the session's sign of life", async () => {
	const portal = await portalWithTwoSessions();

	await lookUp(portal, { text: "task" });

	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"session-seen",
		"tool-call-measured",
	]);
});

test("a search by a dead session tells it it came back", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await lookUp(portal, { text: "zebra" });

	assert.equal(
		answer.text,
		"This session was taken for dead and is live again. Before this call it got its claim on AP-1 back.\nMatches: none",
	);
});
