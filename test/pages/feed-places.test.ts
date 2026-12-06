import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { HistorySection } from "../../src/pages/history-section.ts";
import type { HistoryEvent } from "../../src/pages/item-answer.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { Portal, task } from "../api/portal.ts";

// The place of a feed's line: the slice and the epic its work item is in now.

const at = "2026-12-04T12:00:00Z";

const SLICE = { number: 10, title: "The figures of quality" };
const EPIC = { number: 3, title: "What the portal measures" };

const SLICE_PART =
	'<span class="muted">·</span> <a href="/projects/AP/slices/10" title="The figures of quality">slice 10</a>';
const EPIC_PART =
	'<span class="muted">·</span> <a href="/projects/AP/epics/3" title="What the portal measures">epic 3</a>';

// The place of a line, set apart so that the page can make it smaller.
function where(...parts: readonly string[]): string {
	return `<span class="where"> ${parts.join(" ")}</span>`;
}

const CLAIMED = 'claimed <a href="/projects/AP/items/AP-63">AP-63</a>';

type Place = Pick<FeedEntry, "itemSlice" | "itemEpic">;

function claimed(place: Place = {}): FeedEntry {
	return { at, session: 1, what: "item-claimed", item: "AP-63", ...place };
}

// The cell of what happened of the one entry's row.
function cellOf(entry: FeedEntry): string {
	const feed = new FeedSection(new TimeText("UTC", at), "AP").render([entry]);
	const cell =
		/<td><span class="mark [a-z]+">[a-z-]+<\/span> (.*)<\/td><\/tr>/.exec(
			feed.toString(),
		);
	return cell?.[1] ?? "";
}

test("a line of a work item in a slice and an epic ends with both, the slice first", () => {
	const cell = cellOf(claimed({ itemSlice: SLICE, itemEpic: EPIC }));

	assert.equal(cell, `${CLAIMED}${where(SLICE_PART, EPIC_PART)}`);
});

test("a line of a work item in a slice alone ends with the slice", () => {
	const cell = cellOf(claimed({ itemSlice: SLICE }));

	assert.equal(cell, `${CLAIMED}${where(SLICE_PART)}`);
});

test("a line of a work item in an epic alone ends with the epic", () => {
	const cell = cellOf(claimed({ itemEpic: EPIC }));

	assert.equal(cell, `${CLAIMED}${where(EPIC_PART)}`);
});

test("a line of a work item in neither ends with its sentence, with no dot and no space", () => {
	const cell = cellOf(claimed());

	assert.equal(cell, CLAIMED);
});

test("the title of a slice and of an epic is escaped", () => {
	const title = `<b> "bold"`;

	const cell = cellOf(
		claimed({
			itemSlice: { number: 10, title },
			itemEpic: { number: 3, title },
		}),
	);

	assert.equal(cell.match(/title="&lt;b&gt; &quot;bold&quot;"/g)?.length, 2);
	assert.doesNotMatch(cell, /<b>/);
});

test("the place stands before the second line of a row", () => {
	const cell = cellOf({
		at,
		what: "note-added",
		item: "AP-63",
		text: "A remark.",
		itemSlice: SLICE,
	});

	assert.match(
		cell,
		/AP-63<\/a><span class="where"> <span class="muted">·<\/span> .*slice 10<\/a><\/span><div class="said">A remark\.<\/div>$/,
	);
});

test("the line of a cause has the place once, at its end", () => {
	const cell = cellOf({
		at,
		what: "cause-recorded",
		item: "AP-9",
		cause: "AP-7",
		itemSlice: SLICE,
		itemEpic: EPIC,
	});

	assert.equal(cell.match(/slice 10/g)?.length, 1);
	assert.ok(cell.endsWith(`AP-9</a>${where(SLICE_PART, EPIC_PART)}`));
});

test("a placing in a slice has no place, though its entry has the keys", () => {
	const cell = cellOf({
		at,
		what: "item-placed",
		item: "AP-63",
		slice: 10,
		itemSlice: SLICE,
		itemEpic: EPIC,
	});

	assert.equal(
		cell,
		'placed <a href="/projects/AP/items/AP-63">AP-63</a> in <a href="/projects/AP/slices/10">slice 10</a>',
	);
});

test("a placing in an epic has no place, though its entry has the keys", () => {
	const cell = cellOf({
		at,
		what: "item-placed-in-epic",
		item: "AP-63",
		epic: 3,
		itemSlice: SLICE,
		itemEpic: EPIC,
	});

	assert.equal(
		cell,
		'placed <a href="/projects/AP/items/AP-63">AP-63</a> in <a href="/projects/AP/epics/3">epic 3</a>',
	);
});

test("the line of a bringing back has the place after back", () => {
	const cell = cellOf({
		at,
		what: "item-restored",
		item: "AP-63",
		itemSlice: SLICE,
		itemEpic: EPIC,
	});

	assert.equal(
		cell,
		`brought <a href="/projects/AP/items/AP-63">AP-63</a> back${where(SLICE_PART, EPIC_PART)}`,
	);
});

test("an entry with a slice and no work item, which the answer cannot give, has the place after its sentence", () => {
	const cell = cellOf({
		at,
		session: 1,
		what: "session-took-lead",
		itemSlice: SLICE,
	});

	assert.equal(cell, `took the lead${where(SLICE_PART)}`);
});

test("a work item's history made from an entry with a slice and an epic has no place", () => {
	const details = {
		item: "AP-1",
		cause: "AP-2",
		itemSlice: SLICE,
		itemEpic: EPIC,
	};
	const event: HistoryEvent = {
		at,
		actor: { kind: "session", session: 1 },
		kind: "cause-recorded",
		details,
	};

	const history = new HistorySection(new TimeText("UTC", at), "AP", "AP-1")
		.render([event])
		.toString();

	assert.match(history, /recorded <a[^>]*>AP-2<\/a> as the cause/);
	assert.doesNotMatch(history, /slice|epic|·/);
});

test("a work item claimed in a slice and an epic has its place in the feed of a real portal", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/slices", {
		title: "You see it",
		description: "",
	});
	await portal.post("/projects/AP/epics", {
		title: "Quality",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-1/place", { epic: 1 });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { text } = await portal.getPage("/projects/AP/activity");

	assert.match(
		text,
		/claimed <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span><span class="where"> <span class="muted">·<\/span> <a href="\/projects\/AP\/slices\/1" title="You see it">slice 1<\/a> <span class="muted">·<\/span> <a href="\/projects\/AP\/epics\/1" title="Quality">epic 1<\/a><\/span><\/td><\/tr>/,
	);
});
