import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { TelegramPortal } from "../telegram/telegram-portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-04T12:00:00Z";

const onBySession: FeedEntry = {
	at,
	session: 21,
	what: "telegram-switched",
	on: true,
};

const offByApiCaller: FeedEntry = { at, what: "telegram-switched", on: false };

function render(feed: readonly FeedEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The rows of the feed's body, each as it reads without its marks.
function rowsOf(feed: readonly FeedEntry[]): string[] {
	const markup = render(feed).replace(
		/<span class="mark [^"]*">[^<]*<\/span> /g,
		"",
	);
	return bodyRowsOf(markup).map((cells) => cells.join(" | "));
}

test("a turn on by a session reads that the session switched Telegram on", () => {
	assert.deepEqual(rowsOf([onBySession]), [
		"12:00:00 | session 21 | switched Telegram on",
	]);
});

test("a turn off by an API caller reads that an API caller switched Telegram off", () => {
	assert.deepEqual(rowsOf([offByApiCaller]), [
		"12:00:00 | an API caller | switched Telegram off",
	]);
});

test("a turn on by an API caller, and off by a session, read as the others do", () => {
	assert.deepEqual(
		rowsOf([
			{ ...offByApiCaller, on: true },
			{ ...onBySession, on: false },
		]),
		[
			"12:00:00 | an API caller | switched Telegram on",
			"12:00:00 | session 21 | switched Telegram off",
		],
	);
});

test("a turn's line has the mark change, grey, as a changed order of the open work has", () => {
	assert.match(
		render([offByApiCaller]),
		/<td><span class="mark grey">change<\/span> switched Telegram off<\/td>/,
	);
});

test("the Activity page renders with a turn in its feed", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post("/projects/AP/telegram", { on: true, session: 1 });

	const page = await scene.portal.getPage("/projects/AP/activity");

	assert.equal(page.status, 200);
	assert.match(
		page.text,
		/<span class="mark grey">change<\/span> switched Telegram on/,
	);
});
