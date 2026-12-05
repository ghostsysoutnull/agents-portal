import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

const at = "2026-12-04T12:00:00Z";

function feedSection(): FeedSection {
	return new FeedSection(new TimeText("UTC", at), "AP");
}

// The sentence of the entry's row, as it reads without its links.
function sentenceOf(entry: FeedEntry): string {
	const feed = feedSection().render([entry]);
	const sentence = /<td>[^<]*<\/td><td>(.*)<\/td><\/tr>/.exec(feed.toString());
	return (sentence?.[1] ?? "").replace(/<[^>]*>/g, "");
}

const SENTENCES: ReadonlyArray<readonly [FeedEntry, string]> = [
	[{ at, session: 1, what: "session-took-lead" }, "took the lead"],
	[{ at, session: 1, what: "session-handed-off" }, "handed off"],
	[{ at, session: 1, what: "session-found-dead" }, "was found dead"],
	[{ at, session: 1, what: "session-came-back" }, "came back"],
	[{ at, what: "item-created", item: "AP-7" }, "created AP-7"],
	[{ at, what: "defect-filed", item: "AP-9" }, "filed the defect AP-9"],
	[{ at, session: 1, what: "item-claimed", item: "AP-7" }, "claimed AP-7"],
	[{ at, what: "item-finished", item: "AP-7" }, "finished AP-7"],
	[
		{ at, what: "item-edited", item: "AP-7", changed: ["title"] },
		"changed the title of AP-7",
	],
	[
		{ at, what: "item-edited", item: "AP-7", changed: ["title", "kind"] },
		"changed the title and the kind of AP-7",
	],
	[
		{
			at,
			what: "item-edited",
			item: "AP-7",
			changed: ["title", "description", "kind"],
		},
		"changed the title, the description and the kind of AP-7",
	],
	[{ at, what: "note-added", item: "AP-7" }, "added a note to AP-7"],
	[
		{ at, what: "finding-recorded", item: "AP-7" },
		"recorded a finding on AP-7",
	],
	[
		{ at, what: "finding-rejected", item: "AP-7" },
		"rejected a finding on AP-7",
	],
	[
		{ at, what: "finding-withdrawn", item: "AP-7" },
		"withdrew a finding on AP-7",
	],
	[
		{ at, what: "cause-recorded", item: "AP-9", cause: "AP-7" },
		"recorded AP-7 as the cause of AP-9",
	],
	[
		{ at, what: "item-placed", item: "AP-7", slice: 3 },
		"placed AP-7 in slice 3",
	],
	[
		{ at, what: "item-placed", item: "AP-7", slice: 3, from: 2 },
		"moved AP-7 from slice 2 to slice 3",
	],
	[
		{ at, what: "item-placed", item: "AP-7", from: 2 },
		"took AP-7 out of slice 2",
	],
	[{ at, what: "slice-created", slice: 3 }, "created slice 3"],
	[
		{ at, what: "slice-edited", slice: 3, changed: ["title"] },
		"changed the title of slice 3",
	],
	[
		{ at, what: "slice-edited", slice: 3, changed: ["description"] },
		"changed the description of slice 3",
	],
	[
		{ at, what: "slice-edited", slice: 3, changed: ["title", "description"] },
		"changed the title and the description of slice 3",
	],
	[{ at, what: "slices-ordered" }, "put the slices in order"],
	[
		{ at, session: 1, what: "sub-agent-started", subAgentType: "developer" },
		"a developer sub-agent started",
	],
	[
		{ at, session: 1, what: "sub-agent-started", subAgentType: "Explore" },
		"an Explore sub-agent started",
	],
	[{ at, session: 1, what: "sub-agent-started" }, "a sub-agent started"],
	[
		{ at, session: 1, what: "sub-agent-finished", subAgentType: "Explore" },
		"the Explore sub-agent finished",
	],
];

for (const [entry, sentence] of SENTENCES) {
	test(`a ${entry.what} entry reads "${sentence}"`, () => {
		assert.equal(sentenceOf(entry), sentence);
	});
}

test("an entry with no session says it came from an API caller", () => {
	const feed = feedSection().render([
		{ at, what: "item-created", item: "AP-7" },
	]);

	assert.match(feed.toString(), /<td>an API caller<\/td>/);
});

test("an empty feed says nothing has happened", () => {
	const feed = feedSection().render([]);

	assert.match(feed.toString(), /Nothing has happened yet\./);
});

test("each work item an entry names links to its Item page", () => {
	const feed = feedSection().render([
		{ at, what: "cause-recorded", item: "AP-9", cause: "AP-7" },
	]);

	assert.match(
		feed.toString(),
		/recorded <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> as the cause of <a href="\/projects\/AP\/items\/AP-9">AP-9<\/a>/,
	);
});

test("a placing links its work item and both its slices", () => {
	const feed = feedSection().render([
		{ at, what: "item-placed", item: "AP-7", slice: 3, from: 2 },
	]);

	assert.match(
		feed.toString(),
		/<td>moved <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> from <a href="\/projects\/AP\/slices\/2">slice 2<\/a> to <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("a slice an entry names links to its Slice page", () => {
	const feed = feedSection().render([{ at, what: "slice-created", slice: 3 }]);

	assert.match(
		feed.toString(),
		/<td>created <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("an edit of a slice links the slice", () => {
	const feed = feedSection().render([
		{ at, what: "slice-edited", slice: 3, changed: ["title"] },
	]);

	assert.match(
		feed.toString(),
		/<td>changed the title of <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("putting the slices in order links nothing", () => {
	const feed = feedSection().render([{ at, what: "slices-ordered" }]);

	assert.match(feed.toString(), /<td>put the slices in order<\/td>/);
});

test("a work item's title follows its link, in round brackets and muted", () => {
	const feed = feedSection().render([
		{ at, what: "item-claimed", item: "AP-7", itemTitle: "Commits recorded" },
	]);

	assert.match(
		feed.toString(),
		/<td>claimed <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> <span class="muted">\(Commits recorded\)<\/span><\/td>/,
	);
});

test("a cause's sentence has the titles of both its work items", () => {
	const entry: FeedEntry = {
		at,
		what: "cause-recorded",
		item: "AP-9",
		itemTitle: "A fault",
		cause: "AP-7",
		causeTitle: "Commits recorded",
	};

	assert.equal(
		sentenceOf(entry),
		"recorded AP-7 (Commits recorded) as the cause of AP-9 (A fault)",
	);
});

test("a placing has its work item's title", () => {
	const entry: FeedEntry = {
		at,
		what: "item-placed",
		item: "AP-7",
		itemTitle: "Commits recorded",
		slice: 3,
		from: 2,
	};

	assert.equal(
		sentenceOf(entry),
		"moved AP-7 (Commits recorded) from slice 2 to slice 3",
	);
});

test("a work item's title is escaped", () => {
	const feed = feedSection().render([
		{ at, what: "item-created", item: "AP-7", itemTitle: `<b> "bold"` },
	]);

	assert.match(feed.toString(), /\(&lt;b&gt; &quot;bold&quot;\)/);
});
