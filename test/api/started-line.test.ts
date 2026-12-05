import assert from "node:assert/strict";
import { test } from "node:test";
import { startedLine } from "../../src/main.ts";
import { readSettings } from "../../src/settings.ts";

test("the line the portal prints when it starts names the Slice page's address", () => {
	const line = startedLine(readSettings({}));

	assert.match(line, /\/projects\/\{project\}\/slices\/\{slice\}/);
});
