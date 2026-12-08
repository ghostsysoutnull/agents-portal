import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const MINUTES_TO_THE_HANDOFF_OF_THE_EXAMPLE = 34 * 60 + 10;

async function lookUpFirstTask(portal: Portal): Promise<string> {
	const { text } = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});
	return text;
}

async function describeFirstTask(description: string): Promise<string> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/edit", { description });
	return lookUpFirstTask(portal);
}

async function noteOnFirstTask(...notes: string[]): Promise<string> {
	const portal = await portalWithTwoSessions();
	for (const text of notes) {
		await portal.post("/projects/AP/items/AP-1/note", { text });
	}
	return lookUpFirstTask(portal);
}

// The lines of the last handoff in a briefing, after a handoff with the
// given sections.
async function lastHandoffAfter(sections: object): Promise<string[]> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		...sections,
	});
	const { text } = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});
	const lines = text.split("\n");
	return lines.slice(1, lines.indexOf("Dead sessions: none"));
}

test("a description of one line follows its label on the same line", async () => {
	const text = await describeFirstTask("The title says it all.");

	assert.match(text, /\nDescription: The title says it all\.\nNotes: none/);
});

test("a description of one line is written without its line breaks at the end", async () => {
	const text = await describeFirstTask("The title says it all.\n\n");

	assert.match(text, /\nDescription: The title says it all\.\nNotes: none/);
});

test("a description of several lines is indented under its label, a blank line inside kept empty", async () => {
	const text = await describeFirstTask(
		"A page for one work item.\n\nYou get: everything in one place.\r\n",
	);

	assert.match(
		text,
		/\nDescription:\n {2}A page for one work item\.\n\n {2}You get: everything in one place\.\nNotes: none/,
	);
});

test("a line of only spaces inside a text is written back empty", async () => {
	const text = await describeFirstTask("First.\n   \nSecond.");

	assert.match(
		text,
		/\nDescription:\n {2}First\.\n\n {2}Second\.\nNotes: none/,
	);
});

test("a note of one line follows its author on the same line", async () => {
	const text = await noteOnFirstTask("Begin here.\n");

	assert.match(text, /\nNotes:\n- API caller: Begin here\.\nFindings: none/);
});

test("a note of several lines is indented under its author, a blank line inside kept empty", async () => {
	const text = await noteOnFirstTask("Half done.\n\nNext: the rest.\n\n");

	assert.match(
		text,
		/\nNotes:\n- API caller:\n {2}Half done\.\n\n {2}Next: the rest\.\nFindings: none/,
	);
});

test("a note after a note of several lines starts a line of its own", async () => {
	const text = await noteOnFirstTask("Half done.\nNext: the rest.", "Done.");

	assert.match(
		text,
		/\nNotes:\n- API caller:\n {2}Half done\.\n {2}Next: the rest\.\n- API caller: Done\.\n/,
	);
});

test("a handoff section of one line still starts on the line after its label", async () => {
	const lines = await lastHandoffAfter({ learned: "- Nothing.\n" });

	assert.deepEqual(lines.slice(-2), ["Learned:", "  - Nothing."]);
});

test("each handoff section of several lines is indented under its label", async () => {
	const lines = await lastHandoffAfter({
		done: "- One.\n- Two.",
		left: "- Next: three.\n\n- Not pushed: four.\n",
		learned: "- Five.\r\n- Six.\r\n",
	});

	assert.deepEqual(lines.slice(1), [
		"Done:",
		"  - One.",
		"  - Two.",
		"Left:",
		"  - Next: three.",
		"",
		"  - Not pushed: four.",
		"Learned:",
		"  - Five.",
		"  - Six.",
	]);
});

test("an empty handoff section says none on its label's line", async () => {
	const lines = await lastHandoffAfter({ left: "" });

	assert.deepEqual(lines.slice(3, 5), ["Left: none", "Learned:"]);
});

test("an empty Done section says none on its label's line", async () => {
	const lines = await lastHandoffAfter({ done: "" });

	assert.deepEqual(lines.slice(1, 3), ["Done: none", "Left:"]);
});

test("an empty Learned section says none on its label's line", async () => {
	const lines = await lastHandoffAfter({ learned: "" });

	assert.deepEqual(lines.slice(-1), ["Learned: none"]);
});

test("three empty handoff sections each say none", async () => {
	const lines = await lastHandoffAfter({ done: "", left: "", learned: "" });

	assert.deepEqual(lines.slice(1), [
		"Done: none",
		"Left: none",
		"Learned: none",
	]);
});

test("a handoff section of only spaces says none", async () => {
	const lines = await lastHandoffAfter({ left: "   " });

	assert.deepEqual(lines.slice(3, 5), ["Left: none", "Learned:"]);
});

test("a handoff section of only line breaks says none", async () => {
	const lines = await lastHandoffAfter({ left: "\n\r\n\n" });

	assert.deepEqual(lines.slice(3, 5), ["Left: none", "Learned:"]);
});

test("a handoff section of spaces, tabs and line breaks says none", async () => {
	const lines = await lastHandoffAfter({ left: " \t\n  \r\n\t " });

	assert.deepEqual(lines.slice(3, 5), ["Left: none", "Learned:"]);
});

test("a handoff section of other white space, such as a no-break space, says none", async () => {
	const lines = await lastHandoffAfter({ left: "\u00a0\n\u2003" });

	assert.deepEqual(lines.slice(3, 5), ["Left: none", "Learned:"]);
});

test("a handoff section with one line among blank ones is still written under its label", async () => {
	const lines = await lastHandoffAfter({ left: "\n  \n- Next: three.\n\t\n" });

	assert.deepEqual(lines.slice(3, 9), [
		"Left:",
		"",
		"",
		"  - Next: three.",
		"",
		"Learned:",
	]);
});

test("a work item's detail is read back as the design's example shows it", async () => {
	const portal = await portalWithTwoSessions();
	for (let count = 3; count <= 6; count += 1) {
		await portal.post("/projects/AP/items", task(`Task ${count}`));
	}
	for (let count = 3; count <= 8; count += 1) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
	await portal.post("/projects/AP/items", {
		kind: "feature",
		title: "The Item page",
		description:
			"A page for one work item.\n\nYou get: everything about a work item in one place.",
	});
	await portal.post("/projects/AP/items/AP-7/note", {
		session: 7,
		text: "The address is built and the page is not.\n\nNext: the page's History section.",
	});
	await portal.post("/projects/AP/items/AP-7/note", {
		session: 8,
		text: "Done.",
	});

	const answer = await new McpClient(portal).call("claim", {
		session: 8,
		item: "AP-7",
	});

	assert.equal(
		answer.text,
		[
			"AP-7 feature, started: The Item page",
			"Description:",
			"  A page for one work item.",
			"",
			"  You get: everything about a work item in one place.",
			"Notes:",
			"- session 7:",
			"  The address is built and the page is not.",
			"",
			"  Next: the page's History section.",
			"- session 8: Done.",
			"Session 8 has no name yet: pass sessionName with a claim, also with one on the work item you hold.",
		].join("\n"),
	);
});

test("the last handoff in the briefing is read back as the design's example shows it", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(MINUTES_TO_THE_HANDOFF_OF_THE_EXAMPLE);
	for (let count = 3; count <= 8; count += 1) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
	await portal.post("/projects/AP/sessions/8/handoff", {
		...handoffSections(),
		done: [
			"- AP-41, descriptions that stand alone: each open work item says what it is.",
			"- AP-46, texts in one shape: every new text has a first line and labelled parts.",
		].join("\n"),
		left: "- Next: AP-40, the Activity page as a live dashboard.\n",
		learned: "- Nothing.",
	});

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});

	assert.equal(
		answer.text.split("\nDead sessions")[0],
		[
			"Session 9.",
			"Last handoff: session 8, at 2026-12-05T22:10:00Z",
			"Done:",
			"  - AP-41, descriptions that stand alone: each open work item says what it is.",
			"  - AP-46, texts in one shape: every new text has a first line and labelled parts.",
			"Left:",
			"  - Next: AP-40, the Activity page as a live dashboard.",
			"Learned:",
			"  - Nothing.",
		].join("\n"),
	);
});
