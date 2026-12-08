import assert from "node:assert/strict";
import { test } from "node:test";
import { startedLine } from "../../src/main.ts";
import { readSettings } from "../../src/settings.ts";

test("the line the portal prints when it starts names the Slice page's address", () => {
	const line = startedLine(
		readSettings({ DATABASE_FILE: "/tmp/check/portal.sqlite" }),
	);

	assert.match(line, /\/projects\/\{project\}\/slices\/\{slice\}/);
});

test("the line the portal prints when it starts ends its pages with the Epic page's address, after the Slice page's", () => {
	const line = startedLine(
		readSettings({ DATABASE_FILE: "/tmp/check/portal.sqlite" }),
	);

	assert.match(
		line,
		/\/projects\/\{project\}\/items\/\{item\}, \/projects\/\{project\}\/slices\/\{slice\} and \/projects\/\{project\}\/epics\/\{epic\},/,
	);
});

test("the line the portal prints when it starts names the setup guide's address and the Projects page's first", () => {
	const line = startedLine(
		readSettings({ DATABASE_FILE: "/tmp/check/portal.sqlite" }),
	);

	assert.match(
		line,
		/, \/v1\/logs, \/setup and the pages at \/, \/projects\/\{project\}, /,
	);
});
