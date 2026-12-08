import assert from "node:assert/strict";
import { test } from "node:test";
import { switchedText } from "../../src/api/telegram-address.ts";

const PROJECT = { key: "AP", name: "Agents Portal" };

test("the message for on has the project's key and name in bold, and its words unchanged", () => {
	assert.deepEqual(switchedText(true, PROJECT), {
		text: "Telegram is on for AP, Agents Portal.",
		entities: [{ type: "bold", offset: 19, length: 17 }],
	});
});

test("the message for off has the same style", () => {
	assert.deepEqual(switchedText(false, PROJECT), {
		text: "Telegram is off for AP, Agents Portal.",
		entities: [{ type: "bold", offset: 20, length: 17 }],
	});
});
