import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityEntry,
	MessageEntry,
} from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { Portal, task } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-04T12:00:00Z";

const told: ActivityEntry & MessageEntry = {
	at,
	what: "message-sent",
	session: 86,
	messageNumber: 4,
	text: "The first help page is ready to look at.",
};

const toldOnWorkItem: ActivityEntry & MessageEntry = {
	...told,
	item: "AP-288",
	itemTitle: 'A link "Help" on every page, and the first help page',
	itemSlice: { number: 3, title: "Help" },
};

function render(feed: readonly ActivityEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The rows of the feed's body, each as it reads without its marks.
function rowsOf(feed: readonly ActivityEntry[]): string[] {
	const markup = render(feed).replace(
		/<span class="mark [^"]*">[^<]*<\/span> /g,
		"",
	);
	return bodyRowsOf(markup).map((cells) => cells.join(" | "));
}

test("a message of a session that holds no work item reads that it told you, with its text", () => {
	assert.deepEqual(rowsOf([told]), [
		"12:00:00 | session 86 | told you: The first help page is ready to look at.",
	]);
});

test("a message on a work item names the work item with its title, and its place", () => {
	assert.deepEqual(rowsOf([toldOnWorkItem]), [
		"12:00:00 | session 86 | told you, on AP-288 (A link &quot;Help&quot; on every page, and the first help page): The first help page is ready to look at. · slice 3",
	]);
});

test("the work item is a link to its page", () => {
	assert.match(
		render([toldOnWorkItem]),
		/told you, on <a href="\/projects\/AP\/items\/AP-288">AP-288<\/a>/,
	);
});

test("a text of several lines is whole on one line, its line breaks as spaces", () => {
	const text = "The tests failed.\r\nI am on it.\nMore soon.\n";

	assert.match(
		render([{ ...told, text }]),
		/told you: The tests failed\. I am on it\. More soon\. <\/td>/,
	);
});

test("a text of more than 140 characters is not cut", () => {
	const text = `${"a".repeat(499)}b`;

	assert.deepEqual(rowsOf([{ ...told, text }]), [
		`12:00:00 | session 86 | told you: ${text}`,
	]);
});

test("the text is escaped", () => {
	assert.match(
		render([{ ...told, text: "<b>Ready</b>" }]),
		/told you: &lt;b&gt;Ready&lt;\/b&gt;/,
	);
});

test("a message's line has the mark message, amber, with an amber strip, and no first words under it", () => {
	const markup = render([told]);

	assert.match(markup, /<tr class="strip-amber">/);
	assert.match(markup, /<span class="mark amber">message<\/span> told you/);
	assert.doesNotMatch(markup, /class="said"/);
});

test("the Activity page shows a message from what the record keeps, and the work item's last thing is still its claim", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(2);
	await portal.post("/projects/AP/messages", {
		session: 1,
		text: "The page is ready.",
	});

	const page = await portal.getPage("/projects/AP/activity");
	const activity = await portal.get("/projects/AP/activity");

	const [newest] = bodyRowsOf(
		/<table class="feed">[\s\S]*?<\/table>/.exec(page.text)?.[0] ?? "",
	).map(([, who, what]) => `${who} | ${what}`);
	assert.equal(
		newest,
		"session 1 | message told you, on AP-1 (The first task): The page is ready.",
	);
	assert.equal(activity.body.work.started[0].last.what, "item-claimed");
});
