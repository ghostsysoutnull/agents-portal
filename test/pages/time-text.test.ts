import assert from "node:assert/strict";
import { test } from "node:test";
import { lengthBetween } from "../../src/length-text.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { activityViewWithoutTimeline } from "./timeline-fixtures.ts";

const asOf = "2026-12-04T12:00:00Z";

test("a clock time of the day of the answer is shown as hours, minutes and seconds", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.clockTime("2026-12-04T09:05:07.900Z"), "09:05:07");
});

test("a clock time of another day has its date before it", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.clockTime("2026-12-03T23:59:59Z"), "2026-12-03 23:59:59");
});

test("a clock time is of the time zone given", () => {
	const times = new TimeText("Asia/Tokyo", asOf);

	assert.equal(times.clockTime(asOf), "21:00:00");
});

test("the day of the answer is the day in the time zone given", () => {
	const times = new TimeText("Asia/Tokyo", "2026-12-04T16:00:00Z");

	assert.equal(times.clockTime("2026-12-04T14:00:00Z"), "2026-12-04 23:00:00");
});

test("the Activity page shows its clock times in the time zone given", () => {
	const answer = {
		asOf,
		telegram: { connected: false, on: false } as const,
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
	};

	const page = activityViewWithoutTimeline(
		{ key: "AP", name: "Agents Portal" },
		answer,
		"Asia/Tokyo",
	).render();

	assert.match(
		page.toString(),
		/Live<\/span> <span class="clock time">21<span class="colon">:<\/span>00/,
	);
});

test("less than a minute ago is counted in seconds", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.ago("2026-12-04T11:59:47.500Z"), "12 s ago");
});

test("less than an hour is counted in minutes", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.elapsedSince("2026-12-04T11:55:30Z"), "4 min");
});

test("an hour or more is counted in hours and minutes", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.elapsedSince("2026-12-04T09:54:59Z"), "2 h 5 min");
});

test("a time after the answer counts as no time ago", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.ago("2026-12-04T12:00:03Z"), "0 s ago");
});

test("a day or more is counted in days and hours", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.elapsedSince("2026-12-01T07:30:00Z"), "3 d 4 h");
});

test("a length is cut to whole seconds, never rounded up", () => {
	const times = new TimeText("UTC", asOf);

	assert.equal(times.elapsedSince("2026-12-04T11:58:00.001Z"), "1 min");
});

test("a length between two times is written as every length is", () => {
	assert.equal(
		lengthBetween("2026-12-04T09:00:00Z", "2026-12-04T11:05:30Z"),
		"2 h 5 min",
	);
});

test("a length that ends before it starts is no time", () => {
	assert.equal(
		lengthBetween("2026-12-04T09:00:03Z", "2026-12-04T09:00:00Z"),
		"0 s",
	);
});
