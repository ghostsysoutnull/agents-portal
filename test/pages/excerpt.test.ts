import assert from "node:assert/strict";
import { test } from "node:test";
import { excerptOf } from "../../src/pages/excerpt.ts";

test("the excerpt of a text of one line is that line", () => {
	assert.equal(excerptOf("A remark."), "A remark.");
});

test("the excerpt of a text of several lines is its first line", () => {
	assert.equal(excerptOf("A remark.\n\nMore: a path."), "A remark.");
});

test("the excerpt skips empty lines and lines of whitespace first", () => {
	assert.equal(excerptOf("\n  \n\t\n  A remark.  \nMore."), "A remark.");
});

test("a carriage return before the line feed is not in the excerpt", () => {
	assert.equal(excerptOf("A remark.\r\nMore."), "A remark.");
});

test("a line that starts with the mark of a list's entry loses it", () => {
	assert.equal(
		excerptOf("- One thing is done.\n- Another."),
		"One thing is done.",
	);
});

test("a list's mark followed by two spaces loses both spaces", () => {
	assert.equal(excerptOf("-  x"), "x");
});

test("a line of a hyphen alone stays as it is", () => {
	assert.equal(excerptOf("-"), "-");
});

test("a line of exactly 140 characters is not cut", () => {
	const line = "a".repeat(140);

	assert.equal(excerptOf(line), line);
});

test("a line of 141 characters is cut to 139 and the cut mark", () => {
	assert.equal(excerptOf("a".repeat(141)), `${"a".repeat(139)}…`);
});

test("a line of 142 characters with a list's mark is 140 without it, and is not cut", () => {
	const line = "a".repeat(140);

	assert.equal(excerptOf(`- ${line}`), line);
});

test("a cut that ends on a space loses the space before the cut mark", () => {
	const text = `${"a".repeat(138)} ${"b".repeat(10)}`;

	assert.equal(excerptOf(text), `${"a".repeat(138)}…`);
});

test("a character of two code units at the cut is kept whole", () => {
	const text = `${"a".repeat(138)}😀${"b".repeat(10)}`;

	assert.equal(excerptOf(text), `${"a".repeat(138)}😀…`);
});

test("an empty text has no excerpt", () => {
	assert.equal(excerptOf(""), undefined);
});

test("a text of whitespace alone has no excerpt", () => {
	assert.equal(excerptOf(" \n\t\r\n "), undefined);
});

test("a first line with a subject and backticks is shown as it is written", () => {
	assert.equal(
		excerptOf("Tests: `npm test` passes\nMore."),
		"Tests: `npm test` passes",
	);
});
