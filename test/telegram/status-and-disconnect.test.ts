import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import { disconnect } from "../../src/telegram/disconnect.ts";
import { showStatus } from "../../src/telegram/status.ts";
import { TelegramScene } from "./telegram-scene.ts";

const CONNECTION = {
	token: "123456:secret-key-of-the-bot",
	chat: 4242,
	bot: "portal_bot",
	account: "Anna Lima (@anna)",
};

let scene = new TelegramScene();
afterEach(() => {
	scene.remove();
	scene = new TelegramScene();
});

function file(): ConnectionFile {
	return new ConnectionFile(scene.connectionFile);
}

test("status of a connection names the bot and the account", () => {
	file().write(CONNECTION);

	const status = showStatus(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(
		scene.textOf("output"),
		"Connected to @portal_bot, in the chat with Anna Lima (@anna).\n",
	);
});

test("status with no file is not connected", () => {
	const status = showStatus(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(scene.textOf("output"), "Not connected.\n");
});

test("status of a file that cannot be read names the file and the reason", () => {
	writeFileSync(scene.connectionFile, "[]");

	const status = showStatus(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(
		scene.textOf("output"),
		`Not connected: ${scene.connectionFile} is not a JSON object.\n`,
	);
});

test("disconnect removes a file that is there", () => {
	file().write(CONNECTION);

	const status = disconnect(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(scene.textOf("output"), "Disconnected.\n");
	assert.equal(existsSync(scene.connectionFile), false);
});

test("disconnect removes a file that cannot be read", () => {
	writeFileSync(scene.connectionFile, "not json");

	disconnect(file(), scene.conversation());

	assert.equal(existsSync(scene.connectionFile), false);
});

test("disconnect with no file is not connected", () => {
	const status = disconnect(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(scene.textOf("output"), "Not connected.\n");
});

test("status of a folder at the file's path says it cannot be opened, with status 0", () => {
	mkdirSync(scene.connectionFile);

	const status = showStatus(file(), scene.conversation());

	assert.equal(status, 0);
	assert.equal(
		scene.textOf("output"),
		`Not connected: ${scene.connectionFile} cannot be opened.\n`,
	);
});

test("status of a file the user may not read says it cannot be opened", () => {
	writeFileSync(scene.connectionFile, "{}", { mode: 0o000 });

	showStatus(file(), scene.conversation());

	assert.equal(
		scene.textOf("output"),
		`Not connected: ${scene.connectionFile} cannot be opened.\n`,
	);
});

test("disconnect of a folder at the file's path ends with its line on the error output, status 1", () => {
	mkdirSync(scene.connectionFile);

	const status = disconnect(file(), scene.conversation());

	assert.equal(status, 1);
	assert.equal(
		scene.textOf("error"),
		`${scene.connectionFile} could not be removed.\n`,
	);
	assert.equal(scene.textOf("output"), "");
});
