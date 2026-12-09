import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { isSentKind } from "../../src/telegram/telegram-lines.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-08T12:00:00Z";

const bySession: FeedEntry = {
	at,
	session: 21,
	what: "clone-located",
	folder: "/home/me/agents portal",
};

const byApiCaller: FeedEntry = {
	at,
	what: "clone-located",
	folder: "/srv/agents-portal",
};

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

test("a clone made known by a session reads that the session made the clone known at its folder", () => {
	assert.deepEqual(rowsOf([bySession]), [
		"12:00:00 | session 21 | made the clone known at /home/me/agents portal",
	]);
});

test("a clone made known by an API caller reads that an API caller made it known", () => {
	assert.deepEqual(rowsOf([byApiCaller]), [
		"12:00:00 | an API caller | made the clone known at /srv/agents-portal",
	]);
});

test("its line has the mark change, grey", () => {
	assert.match(
		render([byApiCaller]),
		/<td><span class="mark grey">change<\/span> made the clone known at/,
	);
});

test("Telegram sends nothing for it", () => {
	assert.equal(isSentKind("clone-located"), false);
});
