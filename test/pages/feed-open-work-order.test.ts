import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-04T12:00:00Z";

const oneFirst: FeedEntry = {
	at,
	session: 1,
	what: "order-set",
	items: ["AP-3"],
};

const threeFirst: FeedEntry = {
	at,
	what: "order-set",
	items: ["AP-4", "AP-2", "AP-1"],
};

const noteAdded: FeedEntry = {
	at,
	session: 1,
	what: "note-added",
	item: "AP-7",
	itemTitle: "Commits recorded",
};

const claimed: FeedEntry = { ...noteAdded, what: "item-claimed" };

function render(feed: readonly FeedEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The rows of the feed's body, each as it reads without its marks and links.
function rowsOf(feed: readonly FeedEntry[]): string[] {
	const markup = render(feed).replace(
		/<span class="mark [^"]*">[^<]*<\/span> /g,
		"",
	);
	return bodyRowsOf(markup).map((cells) => cells.join(" | "));
}

test("an order of one work item reads that it put 1 work item first in the open work", () => {
	assert.deepEqual(rowsOf([oneFirst]), [
		"12:00:00 | session 1 | put 1 work item first in the open work",
	]);
});

test("an order of three work items reads that it put 3 work items first in the open work, and names none", () => {
	assert.deepEqual(rowsOf([threeFirst]), [
		"12:00:00 | an API caller | put 3 work items first in the open work",
	]);
});

test("an order's line has the mark change, grey, and no link", () => {
	assert.match(
		render([threeFirst]),
		/<td><span class="mark grey">change<\/span> put 3 work items first in the open work<\/td>/,
	);
});

test("an order's line between two lines of one work item leaves each of them its id and title", () => {
	assert.deepEqual(rowsOf([noteAdded, oneFirst, claimed]), [
		"12:00:00 | session 1 | added a note to AP-7 (Commits recorded)",
		"12:00:00 | session 1 | put 1 work item first in the open work",
		"12:00:00 | session 1 | claimed AP-7 (Commits recorded)",
	]);
});
