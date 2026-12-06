import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readSettings } from "../src/settings.ts";

const realDataFile = fileURLToPath(
	new URL("../data/portal.sqlite", import.meta.url),
);
const otherDataFile = "/tmp/check/portal.sqlite";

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
	const settings = readSettings({ DATABASE_FILE: otherDataFile });

	assert.equal(settings.databaseFile, otherDataFile);
});

test("SILENCE_LIMIT_MINUTES sets the silence limit, beside another data file", () => {
	const settings = readSettings({
		DATABASE_FILE: otherDataFile,
		SILENCE_LIMIT_MINUTES: "2",
	});

	assert.equal(settings.silenceLimit.total("minutes"), 2);
});

test("a setting does not change the others", () => {
	const settings = readSettings({ PORT: "4271" });

	assert.equal(settings.databaseFile, realDataFile);
	assert.equal(settings.silenceLimit.total("minutes"), 30);
});

// Dead sessions are worked out from the log on every read, so another limit
// would read the real record's past differently, and add events to it that
// the 30 minutes cannot explain.
test("a silence limit on the real data file is refused, and the refusal asks for DATABASE_FILE", () => {
	const read = () => readSettings({ SILENCE_LIMIT_MINUTES: "2" });

	assert.throws(read, /DATABASE_FILE/);
});

test("a silence limit is refused when DATABASE_FILE names the real data file", () => {
	const read = () =>
		readSettings({ DATABASE_FILE: realDataFile, SILENCE_LIMIT_MINUTES: "2" });

	assert.throws(read, /DATABASE_FILE/);
});

test("a silence limit of a day is taken", () => {
	const settings = readSettings({
		DATABASE_FILE: otherDataFile,
		SILENCE_LIMIT_MINUTES: "1440",
	});

	assert.equal(settings.silenceLimit.total("minutes"), 1440);
});

const badLimits = ["0", "-5", "1.5", "soon", "", "1441", "200000000000"];
for (const value of [...badLimits, "99999999999999999999"]) {
	test(`a silence limit of "${value}" is refused by the variable's name`, () => {
		const read = () =>
			readSettings({
				DATABASE_FILE: otherDataFile,
				SILENCE_LIMIT_MINUTES: value,
			});

		assert.throws(read, /SILENCE_LIMIT_MINUTES/);
	});
}

test("the highest port, 65535, is taken", () => {
	const settings = readSettings({ PORT: "65535" });

	assert.equal(settings.port, 65535);
});

for (const value of ["0", "-1", "80.5", "http", "", "65536", "70000"]) {
	test(`a port of "${value}" is refused by the variable's name`, () => {
		const read = () => readSettings({ PORT: value });

		assert.throws(read, /PORT/);
	});
}

test("an empty data file is refused by the variable's name", () => {
	const read = () => readSettings({ DATABASE_FILE: "" });

	assert.throws(read, /DATABASE_FILE/);
});

test("with nothing set, Telegram is reached at https://api.telegram.org", () => {
	const settings = readSettings({});

	assert.equal(settings.telegramApiUrl, "https://api.telegram.org");
});

for (const address of ["http://127.0.0.1:4999", "https://telegram.test"]) {
	test(`TELEGRAM_API_URL takes ${address}`, () => {
		const settings = readSettings({ TELEGRAM_API_URL: address });

		assert.equal(settings.telegramApiUrl, address);
	});
}

test("every / at the end of TELEGRAM_API_URL is taken off", () => {
	const settings = readSettings({
		TELEGRAM_API_URL: "http://127.0.0.1:4999/stand-in//",
	});

	assert.equal(settings.telegramApiUrl, "http://127.0.0.1:4999/stand-in");
});

for (const value of ["", "http://", "ftp://x", "telegram"]) {
	test(`a TELEGRAM_API_URL of "${value}" is refused with its line`, () => {
		const read = () => readSettings({ TELEGRAM_API_URL: value });

		assert.throws(read, {
			message:
				"TELEGRAM_API_URL takes an address that starts with http:// or https://",
		});
	});
}
