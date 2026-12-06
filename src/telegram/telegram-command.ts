import type { Clock } from "../record/clock.ts";
import { readSettings, type Settings } from "../settings.ts";
import { type ConnectWaits, connect } from "./connecting.ts";
import { ConnectionFile } from "./connection-file.ts";
import { Conversation, type Outputs, type Prompt } from "./conversation.ts";
import { disconnect } from "./disconnect.ts";
import { type ExitStatus, FAILED } from "./exit-status.ts";
import { showStatus } from "./status.ts";
import { TELEGRAM_REPLY_WAIT } from "./telegram-api.ts";
import { TerminalPrompt } from "./terminal-prompt.ts";

// Run by tools/telegram.sh, which hands on the command's name and nothing
// else. The key is read from the terminal here, never from an argument or the
// environment, where other programs of the machine could see it.

const USAGE = "Usage: bash tools/telegram.sh connect|status|disconnect";

const COMMAND_WAITS: ConnectWaits = {
	message: Temporal.Duration.from({ minutes: 2 }),
	poll: Temporal.Duration.from({ seconds: 20 }),
	reply: TELEGRAM_REPLY_WAIT,
};

const CLOCK: Clock = { now: () => Temporal.Now.instant() };

const OUTPUTS: Outputs = {
	output: { write: (text) => process.stdout.write(text) },
	errorOutput: { write: (text) => process.stderr.write(text) },
};

// status and disconnect ask nothing, and leave the terminal alone.
const NO_PROMPT: Prompt = {
	ask: async () => undefined,
	askHidden: async () => undefined,
};

type Command = (settings: Settings) => Promise<ExitStatus>;

const COMMANDS: Readonly<Record<string, Command>> = {
	connect: (settings) => withTerminalPrompt(settings),
	status: async (settings) =>
		showStatus(ConnectionFile.besideRecord(settings.databaseFile), saying()),
	disconnect: async (settings) =>
		disconnect(ConnectionFile.besideRecord(settings.databaseFile), saying()),
};

async function run(name: string | undefined): Promise<ExitStatus> {
	const command =
		name !== undefined && Object.hasOwn(COMMANDS, name)
			? COMMANDS[name]
			: undefined;
	if (command === undefined) {
		process.stderr.write(`${USAGE}\n`);
		return FAILED;
	}
	const settings = findSettings();
	if (settings === undefined) {
		return FAILED;
	}
	return command(settings);
}

// The settings are read as the portal reads them: a wrong one stops the
// command with its line.
function findSettings(): Settings | undefined {
	try {
		return readSettings(process.env);
	} catch (error) {
		process.stderr.write(`FAILED: ${(error as Error).message}\n`);
		return undefined;
	}
}

async function withTerminalPrompt(settings: Settings): Promise<ExitStatus> {
	const prompt = new TerminalPrompt(process.stdin, process.stdout);
	try {
		return await connect({
			conversation: new Conversation(prompt, OUTPUTS),
			settings,
			waits: COMMAND_WAITS,
			clock: CLOCK,
		});
	} finally {
		prompt.close();
	}
}

function saying(): Conversation {
	return new Conversation(NO_PROMPT, OUTPUTS);
}

if (import.meta.main) {
	process.exitCode = await run(process.argv[2]);
}
