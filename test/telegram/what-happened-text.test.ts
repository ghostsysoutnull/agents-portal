import assert from "node:assert/strict";
import { test } from "node:test";
import { plain, styled } from "../../src/telegram/formatted-text.ts";
import type { EntryLines } from "../../src/telegram/telegram-lines.ts";
import {
	MORE_HAPPENED_LINE,
	whatHappenedText,
} from "../../src/telegram/what-happened-text.ts";

const PROJECT = { key: "AP", name: "Agents Portal" };

function entry(who: string, line: string): EntryLines {
	return { who, lines: plain(line) };
}

function textOf(entries: readonly EntryLines[], moreHappened = false): string {
	return whatHappenedText(PROJECT, entries, moreHappened).text;
}

test("the first line is the project's key and name, in bold, and a blank line follows", () => {
	const message = whatHappenedText(PROJECT, [entry("Session 1", "x")], false);

	assert.equal(message.text.split("\n")[0], "AP · Agents Portal");
	assert.equal(message.text.split("\n")[1], "");
	assert.deepEqual(message.entities[0], {
		type: "bold",
		offset: 0,
		length: 18,
	});
});

test("with no entry and nothing more the message is the project's line", () => {
	assert.equal(textOf([]), "AP · Agents Portal");
});

test("a session's line in bold stands above its lines, and a blank line between entries", () => {
	const message = whatHappenedText(
		PROJECT,
		[entry("Session 1", "▶️ a"), entry("Session 1", "✅ b")],
		false,
	);

	assert.equal(message.text, "AP · Agents Portal\n\nSession 1\n▶️ a\n\n✅ b");
	assert.deepEqual(message.entities[1], {
		type: "bold",
		offset: 20,
		length: 9,
	});
	assert.equal(message.entities.length, 2);
});

test("the session's line comes again each time the session changes from the line before", () => {
	const text = textOf([
		entry("Session 1", "a"),
		entry("Session 2", "b"),
		entry("Session 1", "c"),
	]);

	assert.equal(
		text,
		"AP · Agents Portal\n\nSession 1\na\n\nSession 2\nb\n\nSession 1\nc",
	);
});

test("a line with nobody has no session's line, and the session's line comes again after it", () => {
	const text = textOf([
		entry("Session 1", "a"),
		entry("", "⬆️ p"),
		entry("", "⬆️ q"),
		entry("Session 1", "b"),
	]);

	assert.equal(
		text,
		"AP · Agents Portal\n\nSession 1\na\n\n⬆️ p\n\n⬆️ q\n\nSession 1\nb",
	);
});

test("a line with nobody as the first entry has no session's line", () => {
	assert.equal(textOf([entry("", "⬆️ p")]), "AP · Agents Portal\n\n⬆️ p");
});

test("the line that says some were not sent is the last, in italic", () => {
	const message = whatHappenedText(PROJECT, [entry("Session 1", "a")], true);

	assert.ok(message.text.endsWith(`\n\n${MORE_HAPPENED_LINE}`));
	assert.deepEqual(message.entities.at(-1), {
		type: "italic",
		offset: message.text.length - MORE_HAPPENED_LINE.length,
		length: MORE_HAPPENED_LINE.length,
	});
});

test("with no entry the line that says some were not sent follows the project's line", () => {
	assert.equal(textOf([], true), `AP · Agents Portal\n\n${MORE_HAPPENED_LINE}`);
});

test("the styles of an entry's lines move to where they stand in the message", () => {
	const lines = { who: "Session 1", lines: styled("code", "AP-1") };

	const message = whatHappenedText(PROJECT, [lines], false);

	assert.deepEqual(message.entities.at(-1), {
		type: "code",
		offset: 30,
		length: 4,
	});
	assert.equal(message.text.slice(30), "AP-1");
});
