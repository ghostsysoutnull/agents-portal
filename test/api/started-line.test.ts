import assert from "node:assert/strict";
import { test } from "node:test";
import { startedLine } from "../../src/main.ts";
import { readSettings } from "../../src/settings.ts";

const DATABASE_FILE = "/tmp/check/portal.sqlite";

test("the line the portal prints at its start says where it listens, where every page and address is listed, and its data file", () => {
	const line = startedLine(readSettings({ DATABASE_FILE }));

	assert.equal(
		line,
		"The portal listens on http://127.0.0.1:4270, every page and address is listed at http://127.0.0.1:4270/api, data file /tmp/check/portal.sqlite",
	);
});

test("the line the portal prints at its start follows another port in both addresses", () => {
	const line = startedLine(readSettings({ DATABASE_FILE, PORT: "4275" }));

	assert.equal(
		line,
		"The portal listens on http://127.0.0.1:4275, every page and address is listed at http://127.0.0.1:4275/api, data file /tmp/check/portal.sqlite",
	);
});

test("the line the portal prints at its start ends with the silence limit when it is not 30 minutes", () => {
	const line = startedLine(
		readSettings({ DATABASE_FILE, PORT: "4275", SILENCE_LIMIT_MINUTES: "5" }),
	);

	assert.equal(
		line,
		"The portal listens on http://127.0.0.1:4275, every page and address is listed at http://127.0.0.1:4275/api, data file /tmp/check/portal.sqlite, silence limit 5 minutes",
	);
});

test("the line the portal prints at its start begins with the words the timing tool waits for", () => {
	const line = startedLine(readSettings({ DATABASE_FILE }));

	assert.ok(line.startsWith("The portal listens"));
});
