import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
	ConnectionFile,
	connectionFilePath,
} from "../../src/telegram/connection-file.ts";

const CONNECTION = {
	token: "123456:secret-key-of-the-bot",
	chat: 4242,
	bot: "portal_bot",
	account: "Anna Lima (@anna)",
};

let folder = "";
let path = "";
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "telegram-file-"));
	path = join(folder, "portal.telegram.json");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function readingOfText(text: string) {
	writeFileSync(path, text);
	return new ConnectionFile(path).read();
}

function readingOf(fields: unknown) {
	return readingOfText(JSON.stringify(fields));
}

test("the file of portal.sqlite is portal.telegram.json beside it", () => {
	assert.equal(
		connectionFilePath("/srv/data/portal.sqlite"),
		"/srv/data/portal.telegram.json",
	);
});

test("the file of a name with no dot has .telegram.json added", () => {
	assert.equal(
		connectionFilePath("/srv/data/portal"),
		"/srv/data/portal.telegram.json",
	);
});

test("the file of a name with two dots replaces what follows the last", () => {
	assert.equal(
		connectionFilePath("/tmp/trial.v2.sqlite"),
		"/tmp/trial.v2.telegram.json",
	);
});

test("a connection written is read back with its four keys", () => {
	const file = new ConnectionFile(path);

	file.write(CONNECTION);

	assert.deepEqual(file.read(), { kind: "connected", connection: CONNECTION });
});

test("the file written is readable by its owner only", () => {
	new ConnectionFile(path).write(CONNECTION);

	assert.equal(statSync(path).mode & 0o777, 0o600);
});

test("the file's folder is made when it is missing", () => {
	const deeper = join(folder, "a", "b", "portal.telegram.json");

	new ConnectionFile(deeper).write(CONNECTION);

	assert.equal(existsSync(deeper), true);
});

test("no .new file is left after a write", () => {
	new ConnectionFile(path).write(CONNECTION);

	assert.deepEqual(readdirSync(folder), ["portal.telegram.json"]);
});

test("a .new file left from before is replaced, and made owner-only", () => {
	writeFileSync(`${path}.new`, "half", { mode: 0o644 });
	const file = new ConnectionFile(path);

	file.write(CONNECTION);

	assert.deepEqual(file.read(), { kind: "connected", connection: CONNECTION });
	assert.equal(statSync(path).mode & 0o777, 0o600);
	assert.deepEqual(readdirSync(folder), ["portal.telegram.json"]);
});

test("with no file, it is not connected", () => {
	assert.deepEqual(new ConnectionFile(path).read(), { kind: "not connected" });
});

test("a file that is not JSON cannot be read", () => {
	assert.deepEqual(readingOfText("{token:"), {
		kind: "cannot be read",
		reason: "is not JSON",
	});
});

test("a JSON list cannot be read", () => {
	assert.deepEqual(readingOf([CONNECTION]), {
		kind: "cannot be read",
		reason: "is not a JSON object",
	});
});

for (const key of ["token", "chat", "bot", "account"] as const) {
	test(`a file that lacks ${key} cannot be read`, () => {
		const { [key]: _left, ...others } = CONNECTION;

		assert.deepEqual(readingOf(others), {
			kind: "cannot be read",
			reason: `lacks ${key}`,
		});
	});
}

const WRONG_TYPES = { token: 5, chat: "4242", bot: true, account: ["Anna"] };
for (const [key, value] of Object.entries(WRONG_TYPES)) {
	test(`a file with a ${key} of the wrong type cannot be read`, () => {
		assert.deepEqual(readingOf({ ...CONNECTION, [key]: value }), {
			kind: "cannot be read",
			reason: `has a wrong ${key}`,
		});
	});
}

for (const key of ["token", "bot", "account"]) {
	test(`a file with an empty ${key} cannot be read`, () => {
		assert.deepEqual(readingOf({ ...CONNECTION, [key]: "" }), {
			kind: "cannot be read",
			reason: `has a wrong ${key}`,
		});
	});
}

test("a file with a chat of 1.5 cannot be read", () => {
	assert.deepEqual(readingOf({ ...CONNECTION, chat: 1.5 }), {
		kind: "cannot be read",
		reason: "has a wrong chat",
	});
});

test("with two keys at fault, the first in the order of the keys is named", () => {
	const { chat: _left, ...others } = CONNECTION;

	assert.deepEqual(readingOf({ ...others, account: 3 }), {
		kind: "cannot be read",
		reason: "lacks chat",
	});
});

test("a key beyond the four is ignored", () => {
	assert.deepEqual(readingOf({ ...CONNECTION, colour: "blue" }), {
		kind: "connected",
		connection: CONNECTION,
	});
});

test("the reason for a file that is not JSON does not hold the key in it", () => {
	const reading = readingOfText(`{"token": "${CONNECTION.token}", oops}`);

	assert.equal(reading.kind, "cannot be read");
	assert.doesNotMatch(JSON.stringify(reading), /secret-key/);
});

test("a folder at the file's path cannot be opened", () => {
	mkdirSync(path);

	assert.deepEqual(new ConnectionFile(path).read(), {
		kind: "cannot be read",
		reason: "cannot be opened",
	});
});

test("a file the user may not read cannot be opened", () => {
	writeFileSync(path, JSON.stringify(CONNECTION), { mode: 0o000 });

	assert.deepEqual(new ConnectionFile(path).read(), {
		kind: "cannot be read",
		reason: "cannot be opened",
	});
});

test("a file that cannot be written fails by its path, and leaves the folder and no .new file", () => {
	mkdirSync(path);

	const write = () => new ConnectionFile(path).write(CONNECTION);

	assert.throws(write, {
		name: "ConnectionFileError",
		message: `${path} cannot be written`,
	});
	assert.equal(statSync(path).isDirectory(), true);
	assert.deepEqual(readdirSync(folder), ["portal.telegram.json"]);
});
