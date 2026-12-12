import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityEntry,
	MessageEntry,
} from "../../src/pages/activity-answer.ts";
import { TelegramLines } from "../../src/telegram/telegram-lines.ts";

const AT = "2026-12-04T12:01:00Z";

const TEXT =
	'The first help page is ready to look at, under "Help" on the portal.';

const TITLE = 'A link "Help" on every page, and the first help page';

const lines = new TelegramLines("AP");

const told: ActivityEntry & MessageEntry = {
	at: AT,
	what: "message-sent",
	session: 86,
	sessionName: "help pages build",
	messageNumber: 4,
	text: TEXT,
};

const toldOnWorkItem: ActivityEntry & MessageEntry = {
	...told,
	item: "AP-288",
	itemTitle: TITLE,
};

test("a message on a work item: the line with 💬 and the work item, and the text under it in an open quote", () => {
	const { who, lines: written } = lines.write(toldOnWorkItem, undefined);

	const line = `💬 told you, on AP-288 (${TITLE})`;
	assert.equal(who, "Session 86 · help pages build");
	assert.equal(written.text, `${line}\n${TEXT}`);
	assert.deepEqual(written.entities, [
		{ type: "code", offset: line.indexOf("AP-288"), length: "AP-288".length },
		{ type: "blockquote", offset: line.length + 1, length: TEXT.length },
	]);
});

test("a message of a session that holds no work item: the line reads told you", () => {
	const { lines: written } = lines.write(told, undefined);

	assert.equal(written.text, `💬 told you\n${TEXT}`);
	assert.deepEqual(written.entities, [
		{ type: "blockquote", offset: "💬 told you\n".length, length: TEXT.length },
	]);
});

test("the text is whole, with its line breaks, and without the white space at its edges", () => {
	const text = "  The tests failed.\nI am on it.\n";

	const { lines: written } = lines.write({ ...told, text }, undefined);

	const quoted = "The tests failed.\nI am on it.";
	assert.equal(written.text, `💬 told you\n${quoted}`);
	assert.deepEqual(written.entities, [
		{
			type: "blockquote",
			offset: "💬 told you\n".length,
			length: quoted.length,
		},
	]);
});

test("a text of 500 characters is not cut", () => {
	const text = `${"a".repeat(499)}b`;

	const { lines: written } = lines.write({ ...told, text }, undefined);

	assert.equal(written.text, `💬 told you\n${text}`);
	assert.equal(written.entities[0]?.length, 500);
});

test("the text is sent as written, with nothing escaped", () => {
	const text = "<b>Ready</b> & *done*";

	const { lines: written } = lines.write({ ...told, text }, undefined);

	assert.equal(written.text, `💬 told you\n${text}`);
});
