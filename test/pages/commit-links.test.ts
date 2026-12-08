import assert from "node:assert/strict";
import { test } from "node:test";
import type { CommitAnswer } from "../../src/pages/commit-answer.ts";
import { CommitsSection } from "../../src/pages/commits-section.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

const at = "2026-12-04T12:00:00Z";

const ID = "7aa737f0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2";

const WEB = `https://github.com/ada/engine/commit/${ID}`;

const LINK = `<a href="${WEB}" rel="noreferrer">7aa737f</a>`;

// The markup of a commit with the web given, as one place shows it.
type Shown = (web: string | undefined) => string;

const commit: CommitAnswer = {
	id: ID,
	message: "AP-1: the head",
	author: "Ada Lovelace",
	at,
	branch: { name: "main" },
	state: "pushed",
};

function inFeed(web: string | undefined): string {
	const entry = {
		at,
		what: "commit-recorded" as const,
		commit: ID,
		message: commit.message,
		author: commit.author,
		...(web === undefined ? {} : { web }),
	};
	return new FeedSection(new TimeText("UTC", at), "AP")
		.render([entry])
		.toString();
}

function inCommitsSection(web: string | undefined): string {
	return new CommitsSection(new TimeText("UTC", at), "AP")
		.render([{ ...commit, ...(web === undefined ? {} : { web }) }])
		.toString();
}

const places: ReadonlyArray<readonly [string, Shown]> = [
	["in the feed", inFeed],
	["in the Commits section", inCommitsSection],
];

for (const [where, shown] of places) {
	test(`a commit with a web has its short id linked to it, with the whole id and no referrer, ${where}`, () => {
		assert.ok(shown(WEB).includes(LINK));
	});

	test(`a commit's link opens in the same tab, ${where}`, () => {
		assert.doesNotMatch(shown(WEB), /target=/);
	});

	test(`a commit with no web has its short id as text, ${where}`, () => {
		const markup = shown(undefined);

		assert.ok(markup.includes("7aa737f"));
		assert.doesNotMatch(markup, /<a [^>]*>7aa737f/);
	});

	test(`a commit with a web of another host has its short id as text, ${where}`, () => {
		const markup = shown(`https://gitlab.com/ada/engine/commit/${ID}`);

		assert.doesNotMatch(markup, /gitlab/);
		assert.doesNotMatch(markup, /<a [^>]*>7aa737f/);
	});

	test(`a commit's web on GitHub that is of no repository has its short id as text, ${where}`, () => {
		const markup = shown(`https://github.com/ada/commit/${ID}`);

		assert.doesNotMatch(markup, /<a [^>]*>7aa737f/);
	});

	test(`a commit's web whose repository is not a repository's address has its short id as text, ${where}`, () => {
		const markup = shown('https://github.com/ada/engine"><b>x</b>');

		assert.doesNotMatch(markup, /<a [^>]*>7aa737f/);
		assert.doesNotMatch(markup, /<b>x/);
	});

	test(`a commit's web is escaped in its link, ${where}`, () => {
		const markup = shown('https://github.com/ada/engine/commit/"><b>x</b>');

		assert.ok(
			markup.includes(
				'<a href="https://github.com/ada/engine/commit/&quot;&gt;&lt;b&gt;x&lt;/b&gt;" rel="noreferrer">7aa737f</a>',
			),
		);
	});
}
