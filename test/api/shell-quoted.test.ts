import assert from "node:assert/strict";
import { test } from "node:test";
import { shellQuoted } from "../../src/api/shell-quoted.ts";

test("a folder of letters, digits, /, ., _ and - stands as it is", () => {
	assert.equal(
		shellQuoted("/home/me/agents-portal_2.0/ui"),
		"/home/me/agents-portal_2.0/ui",
	);
});

test("a folder with a space stands between single quotes", () => {
	assert.equal(shellQuoted("/home/me/my work"), "'/home/me/my work'");
});

test("each ' in a folder is written '\\''", () => {
	assert.equal(
		shellQuoted("/home/me/bob's 'work'"),
		"'/home/me/bob'\\''s '\\''work'\\'''",
	);
});

test("any other character puts the folder between quotes, as @, $, a line break and a letter outside ASCII do", () => {
	assert.deepEqual(["/a@b", "/a$b", "/a\nb", "/café"].map(shellQuoted), [
		"'/a@b'",
		"'/a$b'",
		"'/a\nb'",
		"'/café'",
	]);
});

test("an empty text is two quotes", () => {
	assert.equal(shellQuoted(""), "''");
});
