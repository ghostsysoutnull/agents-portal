import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readSettings } from "../src/settings.ts";

const realDataFile = fileURLToPath(
	new URL("../data/portal.sqlite", import.meta.url),
);

test("with nothing set, the port is 4270", () => {
	const settings = readSettings({});

	assert.equal(settings.port, 4270);
});

test("with nothing set, the data file is the repository's data/portal.sqlite", () => {
	const settings = readSettings({});

	assert.equal(settings.databaseFile, realDataFile);
});

test("with nothing set, the silence limit is 30 minutes", () => {
	const settings = readSettings({});

	assert.equal(settings.silenceLimit.total("minutes"), 30);
});

test("PORT sets the port", () => {
	const settings = readSettings({ PORT: "4271" });

	assert.equal(settings.port, 4271);
});

test("DATABASE_FILE sets the data file", () => {
	const settings = readSettings({ DATABASE_FILE: "/tmp/check/portal.sqlite" });

	assert.equal(settings.databaseFile, "/tmp/check/portal.sqlite");
});

test("SILENCE_LIMIT_MINUTES sets the silence limit", () => {
	const settings = readSettings({ SILENCE_LIMIT_MINUTES: "2" });

	assert.equal(settings.silenceLimit.total("minutes"), 2);
});

test("a setting does not change the others", () => {
	const settings = readSettings({ SILENCE_LIMIT_MINUTES: "2" });

	assert.equal(settings.port, 4270);
	assert.equal(settings.databaseFile, realDataFile);
});

for (const value of ["0", "-5", "1.5", "soon", ""]) {
	test(`a silence limit of "${value}" is refused by the variable's name`, () => {
		const read = () => readSettings({ SILENCE_LIMIT_MINUTES: value });

		assert.throws(read, /SILENCE_LIMIT_MINUTES/);
	});
}

for (const value of ["0", "-1", "80.5", "http", ""]) {
	test(`a port of "${value}" is refused by the variable's name`, () => {
		const read = () => readSettings({ PORT: value });

		assert.throws(read, /PORT/);
	});
}

test("an empty data file is refused by the variable's name", () => {
	const read = () => readSettings({ DATABASE_FILE: "" });

	assert.throws(read, /DATABASE_FILE/);
});
