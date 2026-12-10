import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { isSentKind } from "../../src/telegram/telegram-lines.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-09T12:00:00Z";

function render(feed: readonly FeedEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The sentence of each row of the feed's body, as it reads without its marks.
function sentencesOf(feed: readonly FeedEntry[]): string[] {
	const markup = render(feed).replace(
		/<span class="mark [^"]*">[^<]*<\/span> /g,
		"",
	);
	return bodyRowsOf(markup).map((cells) => cells.at(-1) ?? "");
}

test("a worktree made, brought up to date and removed each read as the design writes them", () => {
	const feed: FeedEntry[] = [
		{ at, what: "worktree-made", worktree: "ui", steps: "ran" },
		{ at, what: "worktree-brought-up-to-date", worktree: "ui", steps: "none" },
		{ at, what: "worktree-removed", worktree: "ui" },
	];

	assert.deepEqual(sentencesOf(feed), [
		"made the worktree ui",
		"brought the worktree ui up to date",
		"removed the worktree ui",
	]);
});

test("where comes after what was done: at the terminal, or from the Worktrees page", () => {
	const feed: FeedEntry[] = [
		{ at, what: "worktree-removed", worktree: "ui", where: "terminal" },
		{
			at,
			what: "worktree-brought-up-to-date",
			worktree: "ui",
			steps: "ran",
			where: "page",
		},
	];

	assert.deepEqual(sentencesOf(feed), [
		"removed the worktree ui at the terminal",
		"brought the worktree ui up to date from the Worktrees page",
	]);
});

test("steps that failed come last, after where, in making and in bringing up to date alike", () => {
	const feed: FeedEntry[] = [
		{
			at,
			what: "worktree-made",
			worktree: "ui",
			steps: "failed",
			where: "terminal",
		},
		{
			at,
			what: "worktree-brought-up-to-date",
			worktree: "ui",
			steps: "failed",
		},
	];

	assert.deepEqual(sentencesOf(feed), [
		"made the worktree ui at the terminal, and its steps failed",
		"brought the worktree ui up to date, and its steps failed",
	]);
});

test("who did it stands before, a session or an API caller", () => {
	const feed: FeedEntry[] = [
		{ at, session: 64, what: "worktree-made", worktree: "ui", steps: "ran" },
		{ at, what: "worktree-removed", worktree: "ui" },
	];

	const rows = bodyRowsOf(render(feed)).map((cells) => cells[1]);

	assert.deepEqual(rows, ["session 64", "an API caller"]);
});

test("each has the mark change, grey", () => {
	const markup = render([
		{ at, what: "worktree-made", worktree: "ui", steps: "ran" },
		{ at, what: "worktree-brought-up-to-date", worktree: "ui", steps: "ran" },
		{ at, what: "worktree-removed", worktree: "ui" },
	]);

	assert.equal(
		markup.match(/<span class="mark grey">change<\/span> /g)?.length,
		3,
	);
});

test("Telegram sends none of them", () => {
	assert.deepEqual(
		(
			[
				"worktree-made",
				"worktree-brought-up-to-date",
				"worktree-removed",
			] as const
		).map(isSentKind),
		[false, false, false],
	);
});
