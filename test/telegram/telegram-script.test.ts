import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { answered, StandInTelegram } from "./stand-in-telegram.ts";
import {
	KEY,
	privateMessage,
	TelegramScene,
	telegramOf,
} from "./telegram-scene.ts";

const SCRIPT = fileURLToPath(
	new URL("../../tools/telegram.sh", import.meta.url),
);

const USAGE = "Usage: bash tools/telegram.sh connect|status|disconnect\n";

type Run = {
	readonly code: number | null;
	readonly stdout: string;
	readonly stderr: string;
};

let scene = new TelegramScene();
let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
	scene.remove();
	scene = new TelegramScene();
});

// The script, run with a record file of the scene's own, so that the
// worktree this test runs in is not refused.
function runScript(
	args: readonly string[],
	env: Record<string, string> = {},
	input = "",
): Promise<Run> {
	const child = spawn("bash", [SCRIPT, ...args], {
		env: { ...process.env, DATABASE_FILE: scene.databaseFile, ...env },
	});
	let stdout = "";
	let stderr = "";
	child.stdout.on("data", (chunk) => {
		stdout += chunk;
	});
	child.stderr.on("data", (chunk) => {
		stderr += chunk;
	});
	// The script may end before it reads what is piped in.
	child.stdin.on("error", () => {});
	child.stdin.end(input);
	return new Promise((resolve) =>
		child.on("close", (code) => resolve({ code, stdout, stderr })),
	);
}

test("the script with no command prints how it is used, with status 1", async () => {
	const run = await runScript([]);

	assert.equal(run.code, 1);
	assert.equal(run.stderr, USAGE);
	assert.equal(run.stdout, "");
});

test("the script with a command it does not know prints how it is used, with status 1", async () => {
	const run = await runScript(["join"]);

	assert.equal(run.code, 1);
	assert.equal(run.stderr, USAGE);
});

test("a wrong PORT stops a command with FAILED: before its line", async () => {
	const run = await runScript(["status"], { PORT: "http" });

	assert.equal(run.code, 1);
	assert.match(run.stderr, /^FAILED: PORT takes a whole number/);
	assert.equal(run.stdout, "");
});

test("a wrong TELEGRAM_API_URL stops a command with its line", async () => {
	const run = await runScript(["status"], { TELEGRAM_API_URL: "ftp://x" });

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		"FAILED: TELEGRAM_API_URL takes an address that starts with http:// or https://\n",
	);
});

test("the script runs status beside the record file", async () => {
	const run = await runScript(["status"]);

	assert.deepEqual(run, { code: 0, stdout: "Not connected.\n", stderr: "" });
});

test("the script connects with the key and the answer piped in", async () => {
	telegram = await StandInTelegram.start(
		telegramOf({ waiting: [answered([privateMessage(1)])] }),
	);

	const run = await runScript(
		["connect"],
		{ TELEGRAM_API_URL: telegram.url() },
		`${KEY}\ny\n`,
	);

	assert.equal(run.code, 0);
	assert.match(
		run.stdout,
		/Connected to @portal_bot, in the chat with Anna\.\nTurn Telegram on for a project at the top of its Activity page\.\n$/,
	);
	assert.equal(run.stderr, "");
});
