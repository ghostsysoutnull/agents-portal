import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { portalWithTwoSessions } from "../api/portal.ts";
import {
	makeKind,
	recordFault,
	sortFindings,
	startRetrospective,
} from "./quality-portals.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-04T12:00:00Z";

function sorting(findingCount: number, kindCount: number): FeedEntry {
	return { at, session: 3, what: "findings-sorted", findingCount, kindCount };
}

function render(feed: readonly FeedEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The cell of what happened, with its mark and its sentence.
function whatHappenedOf(entry: FeedEntry): string {
	const [cells] = bodyRowsOf(render([entry]));
	return cells?.at(-1) ?? "";
}

for (const [findingCount, kindCount, sentence] of [
	[1, 1, "sorted 1 finding into 1 kind of fault"],
	[3, 1, "sorted 3 findings into 1 kind of fault"],
	[3, 2, "sorted 3 findings into 2 kinds of fault"],
	[12, 3, "sorted 12 findings into 3 kinds of fault"],
] as const) {
	test(`a sorting of ${findingCount} under ${kindCount} reads "${sentence}", after the mark change`, () => {
		assert.equal(
			whatHappenedOf(sorting(findingCount, kindCount)),
			`change ${sentence}`,
		);
	});
}

test("a sorting's line has the mark change, grey, names no work item and has no link", () => {
	assert.match(
		render([sorting(3, 2)]),
		/<td><span class="mark grey">change<\/span> sorted 3 findings into 2 kinds of fault<\/td>/,
	);
});

test("a sorting on the Activity page is a line of the feed, with its mark and its sentence", async () => {
	const portal = await portalWithTwoSessions();
	await recordFault(portal, "AP-1");
	await recordFault(portal, "AP-2");
	await startRetrospective(portal, 2);
	await makeKind(portal, "a rule with a gap", 2);
	await sortFindings(
		portal,
		[
			{ item: "AP-1", number: 1, kind: 1 },
			{ item: "AP-2", number: 1, kind: 1 },
		],
		2,
	);

	const { text } = await portal.getPage("/projects/AP/activity");

	assert.match(
		text,
		/<td><span class="mark grey">change<\/span> sorted 2 findings into 1 kind of fault<\/td>/,
	);
});
