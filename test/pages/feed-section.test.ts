import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

const at = "2026-12-04T12:00:00Z";

function feedSection(): FeedSection {
	return new FeedSection(new TimeText("UTC", at), "AP");
}

// The sentence of the entry's row, after its mark, as it reads without its
// links.
function sentenceOf(entry: FeedEntry): string {
	const feed = feedSection().render([entry]);
	const sentence =
		/<td>[^<]*<\/td><td><span class="mark [a-z]+">[a-z-]+<\/span> (.*)<\/td><\/tr>/.exec(
			feed.toString(),
		);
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
	[
		{ at, what: "item-placed-in-epic", item: "AP-7", epic: 2 },
		"placed AP-7 in epic 2",
	],
	[
		{ at, what: "item-placed-in-epic", item: "AP-7", epic: 2, from: 1 },
		"moved AP-7 from epic 1 to epic 2",
	],
	[
		{ at, what: "item-placed-in-epic", item: "AP-7", from: 1 },
		"took AP-7 out of epic 1",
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
	[{ at, what: "epic-created", epic: 2 }, "created epic 2"],
	[
		{ at, what: "epic-edited", epic: 2, changed: ["title"] },
		"changed the title of epic 2",
	],
	[
		{ at, what: "epic-edited", epic: 2, changed: ["description"] },
		"changed the description of epic 2",
	],
	[
		{ at, what: "epic-edited", epic: 2, changed: ["title", "description"] },
		"changed the title and the description of epic 2",
	],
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
		/<td><span class="mark grey">change<\/span> moved <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> from <a href="\/projects\/AP\/slices\/2">slice 2<\/a> to <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("a placing in an epic links its work item and both its epics", () => {
	const feed = feedSection().render([
		{ at, what: "item-placed-in-epic", item: "AP-7", epic: 2, from: 1 },
	]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> moved <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> from <a href="\/projects\/AP\/epics\/1">epic 1<\/a> to <a href="\/projects\/AP\/epics\/2">epic 2<\/a><\/td>/,
	);
});

test("a slice an entry names links to its Slice page", () => {
	const feed = feedSection().render([{ at, what: "slice-created", slice: 3 }]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> created <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("an edit of a slice links the slice", () => {
	const feed = feedSection().render([
		{ at, what: "slice-edited", slice: 3, changed: ["title"] },
	]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> changed the title of <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("putting the slices in order links nothing", () => {
	const feed = feedSection().render([{ at, what: "slices-ordered" }]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> put the slices in order<\/td>/,
	);
});

test("an edit of an epic links the epic, with no title under the pointer", () => {
	const feed = feedSection().render([
		{ at, what: "epic-edited", epic: 2, changed: ["title"] },
	]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> changed the title of <a href="\/projects\/AP\/epics\/2">epic 2<\/a><\/td>/,
	);
});

test("an epic an entry creates links to its Epic page", () => {
	const feed = feedSection().render([{ at, what: "epic-created", epic: 2 }]);

	assert.match(
		feed.toString(),
		/<td><span class="mark grey">change<\/span> created <a href="\/projects\/AP\/epics\/2">epic 2<\/a><\/td>/,
	);
});

test("taking a work item out of an epic links the epic left", () => {
	const feed = feedSection().render([
		{ at, what: "item-placed-in-epic", item: "AP-7", from: 1 },
	]);

	assert.match(
		feed.toString(),
		/took <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> out of <a href="\/projects\/AP\/epics\/1">epic 1<\/a><\/td>/,
	);
});

test("a work item's title follows its link, in round brackets and muted", () => {
	const feed = feedSection().render([
		{ at, what: "item-claimed", item: "AP-7", itemTitle: "Commits recorded" },
	]);

	assert.match(
		feed.toString(),
		/<td><span class="mark amber">claimed<\/span> claimed <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> <span class="muted">\(Commits recorded\)<\/span><\/td>/,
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

const MARKS: ReadonlyArray<readonly [FeedEntry, string]> = [
	[{ at, what: "item-finished", item: "AP-7" }, 'green">done'],
	[{ at, session: 1, what: "item-claimed", item: "AP-7" }, 'amber">claimed'],
	[{ at, what: "defect-filed", item: "AP-9" }, 'red">defect'],
	[{ at, what: "cause-recorded", item: "AP-9", cause: "AP-7" }, 'red">defect'],
	[{ at, what: "finding-recorded", item: "AP-7" }, 'red">finding'],
	[{ at, what: "finding-rejected", item: "AP-7" }, 'red">finding'],
	[{ at, what: "finding-withdrawn", item: "AP-7" }, 'red">finding'],
	[{ at, session: 1, what: "sub-agent-started" }, 'blue">sub-agent'],
	[
		{ at, session: 1, what: "sub-agent-finished", subAgentType: "Explore" },
		'blue">sub-agent',
	],
	[{ at, session: 1, what: "session-took-lead" }, 'grey">session'],
	[{ at, session: 1, what: "session-handed-off" }, 'grey">session'],
	[{ at, session: 1, what: "session-found-dead" }, 'grey">session'],
	[{ at, session: 1, what: "session-came-back" }, 'grey">session'],
	[{ at, what: "item-created", item: "AP-7" }, 'grey">change'],
	[
		{ at, what: "item-edited", item: "AP-7", changed: ["title"] },
		'grey">change',
	],
	[{ at, what: "item-placed", item: "AP-7", slice: 3 }, 'grey">change'],
	[{ at, what: "item-placed-in-epic", item: "AP-7", epic: 2 }, 'grey">change'],
	[{ at, what: "note-added", item: "AP-7" }, 'grey">change'],
	[{ at, what: "slice-created", slice: 3 }, 'grey">change'],
	[{ at, what: "slice-edited", slice: 3, changed: ["title"] }, 'grey">change'],
	[{ at, what: "slices-ordered" }, 'grey">change'],
	[{ at, what: "epic-created", epic: 2 }, 'grey">change'],
	[{ at, what: "epic-edited", epic: 2, changed: ["title"] }, 'grey">change'],
];

for (const [entry, mark] of MARKS) {
	test(`a ${entry.what} line starts with the mark ${mark.replace('">', " ")}`, () => {
		const feed = feedSection().render([entry]);

		assert.match(
			feed.toString(),
			new RegExp(`<td><span class="mark ${mark}</span> `),
		);
	});
}

// A length of time is written as on every page: minutes without seconds.
test("a finished sub-agent whose start is known reads how long it ran", () => {
	const entry: FeedEntry = {
		at: "2026-12-04T12:01:28.900Z",
		session: 1,
		what: "sub-agent-finished",
		subAgentType: "reviewer",
		startedAt: "2026-12-04T12:00:00Z",
	};

	assert.equal(sentenceOf(entry), "the reviewer sub-agent ran for 1 min");
});

// The rows of the feed's body, each as it reads without its marks and links.
function rowsOf(feed: readonly FeedEntry[]): string[] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(
		feedSection().render(feed).toString(),
	);
	return (body?.[1] ?? "")
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			row
				.replace(/<span class="mark [^"]*">[^<]*<\/span> /, "")
				.replace(/<\/td><td[^>]*>/g, " | ")
				.replace(/<[^>]*>/g, "")
				.trim(),
		);
}

const claimed: FeedEntry = {
	at,
	session: 1,
	what: "item-claimed",
	item: "AP-7",
	itemTitle: "Commits recorded",
};
const noteAdded: FeedEntry = {
	at,
	session: 1,
	what: "note-added",
	item: "AP-7",
	itemTitle: "Commits recorded",
};

test("two lines of one work item stand under a heading with its id and title, and leave it out", () => {
	assert.deepEqual(rowsOf([noteAdded, claimed]), [
		"AP-7 Commits recorded",
		"12:00:00 | 1 | added a note",
		"12:00:00 | 1 | claimed",
	]);
});

test("a group's heading spans the three columns and links its work item", () => {
	const feed = feedSection().render([noteAdded, claimed]).toString();

	assert.match(
		feed,
		/<tr class="group-heading"><td colspan="3"><a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> Commits recorded<\/td><\/tr>/,
	);
});

test("a line alone keeps its work item in its sentence, under no heading", () => {
	assert.deepEqual(rowsOf([claimed]), [
		"12:00:00 | 1 | claimed AP-7 (Commits recorded)",
	]);
});

test("a line with no work item ends a group", () => {
	const tookLead: FeedEntry = { at, session: 1, what: "session-took-lead" };

	assert.deepEqual(rowsOf([noteAdded, tookLead, claimed]), [
		"12:00:00 | 1 | added a note to AP-7 (Commits recorded)",
		"12:00:00 | 1 | took the lead",
		"12:00:00 | 1 | claimed AP-7 (Commits recorded)",
	]);
});

test("a line of another work item ends a group", () => {
	const otherCreated: FeedEntry = {
		at,
		what: "item-created",
		item: "AP-8",
		itemTitle: "Branches recorded",
	};

	assert.deepEqual(rowsOf([noteAdded, claimed, otherCreated]), [
		"AP-7 Commits recorded",
		"12:00:00 | 1 | added a note",
		"12:00:00 | 1 | claimed",
		"12:00:00 | an API caller | created AP-8 (Branches recorded)",
	]);
});

test("a cause inside a group is named with its title", () => {
	const filed: FeedEntry = {
		at,
		what: "defect-filed",
		item: "AP-9",
		itemTitle: "A fault",
	};
	const cause: FeedEntry = {
		at,
		what: "cause-recorded",
		item: "AP-9",
		itemTitle: "A fault",
		cause: "AP-7",
		causeTitle: "Commits recorded",
	};

	assert.deepEqual(rowsOf([cause, filed]), [
		"AP-9 A fault",
		"12:00:00 | an API caller | recorded AP-7 (Commits recorded) as the cause",
		"12:00:00 | an API caller | filed the defect",
	]);
});

test("a placing inside a group names its work item as it", () => {
	const placed: FeedEntry = {
		at,
		what: "item-placed",
		item: "AP-7",
		itemTitle: "Commits recorded",
		slice: 3,
	};

	assert.deepEqual(rowsOf([placed, claimed]).slice(1, 2), [
		"12:00:00 | an API caller | placed it in slice 3",
	]);
});

test("a placing in an epic is grouped with the lines of its work item, and names it as it", () => {
	const placed: FeedEntry = {
		at,
		what: "item-placed-in-epic",
		item: "AP-7",
		itemTitle: "Commits recorded",
		epic: 2,
	};

	assert.deepEqual(rowsOf([placed, claimed]).slice(0, 2), [
		"AP-7 Commits recorded",
		"12:00:00 | an API caller | placed it in epic 2",
	]);
});

test("a finished sub-agent's length is cut to whole seconds", () => {
	const entry: FeedEntry = {
		at: "2026-12-04T12:00:28.900Z",
		session: 1,
		what: "sub-agent-finished",
		subAgentType: "reviewer",
		startedAt: "2026-12-04T12:00:00Z",
	};

	assert.equal(sentenceOf(entry), "the reviewer sub-agent ran for 28 s");
});

test("a group's heading has its work item's title escaped", () => {
	const title = `<b> "bold"`;
	const feed = feedSection().render([
		{ ...noteAdded, itemTitle: title },
		{ ...claimed, itemTitle: title },
	]);

	assert.match(
		feed.toString(),
		/<td colspan="3"><a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> &lt;b&gt; &quot;bold&quot;<\/td>/,
	);
});
