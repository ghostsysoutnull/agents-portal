import assert from "node:assert/strict";
import { test } from "node:test";
import { ClaimsBar } from "../../src/pages/claims-bar.ts";
import type { ClaimAnswer, ItemAnswer } from "../../src/pages/item-answer.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { atMinute, created, event, itemAnswer, noon } from "./item-answers.ts";

// AP-1 created at noon and finished at the given minute, as of an hour later.
function doneAt(finishMinute: number, claims: ClaimAnswer[]): ItemAnswer {
	const answer = itemAnswer({
		asOf: atMinute(60),
		history: [
			created(),
			event("item-finished", { at: atMinute(finishMinute) }),
		],
		claims,
	});
	return { ...answer, item: { ...answer.item, status: "done" } };
}

function claim(fromMinute: number, toMinute?: number): ClaimAnswer {
	const beganAt = atMinute(fromMinute);
	return toMinute === undefined
		? { session: 10, beganAt }
		: { session: 10, beganAt, endedAt: atMinute(toMinute) };
}

function barOf(answer: ItemAnswer): string {
	return new ClaimsBar(new TimeText("UTC", answer.asOf))
		.render(answer)
		.toString();
}

// The style of each claim's stretch, in order.
function stretchesOf(bar: string): string[] {
	return [...bar.matchAll(/style="([^"]*)"/g)].map(([, style]) => style ?? "");
}

test("each claim is a stretch of the bar from its start to its end, in parts of the time from creation to finish", () => {
	const bar = barOf(doneAt(10, [claim(1, 5)]));

	assert.deepEqual(stretchesOf(bar), ["left:10.00%;width:40.00%"]);
});

test("where a stretch starts and how wide it is are rounded to two decimals", () => {
	const bar = barOf(doneAt(3, [claim(1, 2)]));

	assert.deepEqual(stretchesOf(bar), ["left:33.33%;width:33.33%"]);
});

test("a claim still held runs to the time of the answer, as does the bar of a work item not finished", () => {
	const answer = itemAnswer({
		asOf: atMinute(10),
		history: [created()],
		claims: [claim(5)],
	});

	const bar = barOf(answer);

	assert.deepEqual(stretchesOf(bar), ["left:50.00%;width:50.00%"]);
});

test("a short claim that ends at the finish is widened to 0.50 and moved back to stay on the bar", () => {
	const bar = barOf(doneAt(1000, [claim(999, 1000)]));

	assert.deepEqual(stretchesOf(bar), ["left:99.50%;width:0.50%"]);
});

test("a stretch has its session under the pointer", () => {
	const bar = barOf(doneAt(10, [claim(1, 5)]));

	assert.match(
		bar,
		/<span class="held" style="[^"]*" title="session 10"><\/span>/,
	);
});

test("the bar is hidden from a screen reader", () => {
	const bar = barOf(doneAt(10, [claim(1, 5)]));

	assert.match(bar, /^<div class="timeline" aria-hidden="true">/);
});

test("under the bar of a finished work item, a muted line reads when it was created and when it was finished", () => {
	const bar = barOf(doneAt(10, [claim(1, 5)]));

	assert.match(
		bar,
		/<p class="muted scale"><span><span class="time">12:00:00<\/span> created<\/span><span>finished <span class="time">12:10:00<\/span><\/span><\/p>/,
	);
});

test("under the bar of a work item not finished, the line ends with now and the time of the answer", () => {
	const answer = itemAnswer({
		asOf: atMinute(10),
		history: [created()],
		claims: [claim(5)],
	});

	const bar = barOf(answer);

	assert.match(
		bar,
		/<span>now <span class="time">12:10:00<\/span><\/span><\/p>/,
	);
});

test("a bar whose start and end are one moment is left out, with its line", () => {
	const bar = barOf(doneAt(0, [claim(0, 0)]));

	assert.equal(bar, "");
});

test("a half at the second decimal that floating point holds a hair under is rounded upward", () => {
	const afterNoon = (milliseconds: number) =>
		Temporal.Instant.from(noon).add({ milliseconds }).toString();
	const answer = itemAnswer({
		asOf: afterNoon(200_000),
		history: [created()],
		claims: [{ session: 10, beganAt: noon, endedAt: afterNoon(2_010) }],
	});

	const bar = barOf(answer);

	assert.deepEqual(stretchesOf(bar), ["left:0.00%;width:1.01%"]);
});
