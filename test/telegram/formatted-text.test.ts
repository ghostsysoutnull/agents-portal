import assert from "node:assert/strict";
import { test } from "node:test";
import {
	cutFormatted,
	joined,
	plain,
	styled,
	withStyleOver,
} from "../../src/telegram/formatted-text.ts";

test("a text of nothing in a style has no style", () => {
	assert.deepEqual(styled("bold", ""), { text: "", entities: [] });
});

test("joined parts move each style to where its text stands, after the separator", () => {
	const text = joined(
		[styled("bold", "ab"), plain("cd"), styled("code", "e")],
		"\n",
	);

	assert.equal(text.text, "ab\ncd\ne");
	assert.deepEqual(text.entities, [
		{ type: "bold", offset: 0, length: 2 },
		{ type: "code", offset: 6, length: 1 },
	]);
});

test("offsets count UTF-16 units: an emoji is two", () => {
	const text = joined([plain("😀 "), styled("bold", "x")], "");

	assert.deepEqual(text.entities, [{ type: "bold", offset: 3, length: 1 }]);
});

test("no part joins to nothing", () => {
	assert.deepEqual(joined([], "\n"), { text: "", entities: [] });
});

test("a style is put over a part of a text that already has one", () => {
	const text = withStyleOver(styled("bold", "abc"), {
		type: "code",
		offset: 1,
		length: 2,
	});

	assert.deepEqual(text.entities, [
		{ type: "bold", offset: 0, length: 3 },
		{ type: "code", offset: 1, length: 2 },
	]);
});

test("a text that is not too long is not cut", () => {
	const text = styled("bold", "abc");

	assert.deepEqual(cutFormatted(text, 3), text);
});

test("a cut text keeps a style up to the cut, and none runs past the end", () => {
	const text = joined([styled("bold", "abcdef"), styled("code", "gh")], "");

	const cut = cutFormatted(text, 4);

	assert.equal(cut.text, "abcd…");
	assert.deepEqual(cut.entities, [{ type: "bold", offset: 0, length: 4 }]);
});

test("a style that starts at the cut is dropped", () => {
	const text = joined([plain("abcd"), styled("code", "ef")], "");

	assert.deepEqual(cutFormatted(text, 4).entities, []);
	assert.deepEqual(cutFormatted(text, 4).text, "abcd…");
});

test("a cut that would fall inside an emoji keeps one unit fewer, and no style ends inside the pair or past the end", () => {
	const text = joined([styled("bold", "ab😀"), styled("code", "cd")], "");

	const cut = cutFormatted(text, 3);

	assert.equal(cut.text, "ab…");
	assert.deepEqual(cut.entities, [{ type: "bold", offset: 0, length: 2 }]);
});
