import type { Clock } from "../record/clock.ts";
import type { Settings } from "../settings.ts";
import {
	KEY_CHECK_FAILURES,
	resultOf,
	SENDING_FAILURES,
	UPDATES_FAILURES,
} from "./call-failures.ts";
import { ConnectFailedError } from "./connect-failed-error.ts";
import { type Connection, connectionText } from "./connection.ts";
import { ConnectionFile } from "./connection-file.ts";
import { ConnectionFileError } from "./connection-file-error.ts";
import type { Conversation } from "./conversation.ts";
import { type ExitStatus, FAILED, SUCCEEDED } from "./exit-status.ts";
import { type FoundChat, MessageWait } from "./message-wait.ts";
import { READ_UPDATES, TelegramApi } from "./telegram-api.ts";

// The command gives 2 minutes, 20 seconds and 10 seconds. A test gives
// shorter ones, so that it does not wait.
export type ConnectWaits = {
	readonly message: Temporal.Duration;
	readonly poll: Temporal.Duration;
	readonly reply: Temporal.Duration;
};

export type ConnectSetup = {
	readonly conversation: Conversation;
	readonly settings: Settings;
	readonly waits: ConnectWaits;
	readonly clock: Clock;
};

const FIRST_MESSAGE = "The Agents Portal is connected.";

const WHERE_THE_SWITCH_IS =
	"Turn Telegram on for a project at the top of its Activity page.";

const CONNECTED_ALREADY = "To connect again, run disconnect first.";

// What follows the last update written before connect started: the newest
// update alone is asked for.
const NEWEST_UPDATE = -1;

// connect: checks the bot's key, finds the human's chat, sends it the first
// message and only then writes the file.
export async function connect(setup: ConnectSetup): Promise<ExitStatus> {
	try {
		return await new Connecting(setup).run();
	} catch (error) {
		if (!(error instanceof ConnectFailedError)) {
			throw error;
		}
		setup.conversation.fail(error.message);
		return FAILED;
	}
}

class Connecting {
	readonly #setup: ConnectSetup;
	readonly #file: ConnectionFile;

	constructor(setup: ConnectSetup) {
		this.#setup = setup;
		this.#file = ConnectionFile.besideRecord(setup.settings.databaseFile);
	}

	async run(): Promise<ExitStatus> {
		const connected = this.#findConnection();
		if (connected !== undefined) {
			this.#sayConnectedAlready(connected);
			return FAILED;
		}
		const token = await this.#askKey();
		const api = this.#apiFor(token);
		const bot = await this.#checkKey(api);
		const chat = await this.#waitForTheHuman(api, bot);
		await dropWhatWasRead(api, chat.readPoint);
		resultOf(
			await api.sendMessage(chat.chatId, FIRST_MESSAGE),
			SENDING_FAILURES,
		);
		const connection = { token, chat: chat.chatId, bot, account: chat.account };
		this.#keep(connection);
		this.#setup.conversation.say(`Connected to ${connectionText(connection)}.`);
		this.#setup.conversation.say(WHERE_THE_SWITCH_IS);
		return SUCCEEDED;
	}

	// The chat has the first message by then.
	#keep(connection: Connection): void {
		try {
			this.#file.write(connection);
		} catch (error) {
			if (!(error instanceof ConnectionFileError)) {
				throw error;
			}
			throw new ConnectFailedError(
				`The connection could not be kept: ${error.message}.`,
			);
		}
	}

	// A file that cannot be read counts as no connection: connect goes on.
	#findConnection(): Connection | undefined {
		const reading = this.#file.read();
		return reading.kind === "connected" ? reading.connection : undefined;
	}

	// Telegram allows one reader for a bot, and the portal reads it while it
	// is connected. Nothing is changed.
	#sayConnectedAlready(connected: Connection): void {
		const { conversation } = this.#setup;
		conversation.say(
			`The portal is connected to ${connectionText(connected)}.`,
		);
		conversation.fail(CONNECTED_ALREADY);
	}

	async #askKey(): Promise<string> {
		const token = await this.#setup.conversation.askKey("The bot's key: ");
		if (token === "") {
			throw new ConnectFailedError("No key was given.");
		}
		return token;
	}

	#apiFor(token: string): TelegramApi {
		const { settings, waits } = this.#setup;
		return new TelegramApi({
			apiUrl: settings.telegramApiUrl,
			token,
			replyWait: waits.reply,
		});
	}

	async #checkKey(api: TelegramApi): Promise<string> {
		const { username } = resultOf(await api.getMe(), KEY_CHECK_FAILURES);
		this.#setup.conversation.say(`The bot is @${username}.`);
		return username;
	}

	async #waitForTheHuman(api: TelegramApi, bot: string): Promise<FoundChat> {
		const offset = await this.#offsetAfterEarlierMessages(api);
		const { conversation, clock, waits } = this.#setup;
		conversation.say(
			`Send @${bot} any message from your Telegram account now. This waits for 2 minutes.`,
		);
		const wait = new MessageWait(
			{
				api,
				conversation,
				clock,
				messageWait: waits.message,
				pollWait: waits.poll,
			},
			offset,
		);
		return wait.getHumanChat();
	}

	// What was written to the bot before connect started is left out.
	async #offsetAfterEarlierMessages(
		api: TelegramApi,
	): Promise<number | undefined> {
		const ending = await api.getUpdates({ offset: NEWEST_UPDATE, timeout: 0 });
		const newest = resultOf(ending, UPDATES_FAILURES).at(-1);
		return newest === undefined ? undefined : newest.update_id + 1;
	}
}

// Telegram drops what connect read, the human's own message among them, so
// that the portal's reader does not take that message as the answer to an
// open question. The kinds the reader reads are given, so that a tap made
// before its first call is kept.
async function dropWhatWasRead(
	api: TelegramApi,
	readPoint: number,
): Promise<void> {
	const request = {
		offset: readPoint,
		timeout: 0,
		allowed_updates: READ_UPDATES,
	};
	resultOf(await api.getUpdates(request), UPDATES_FAILURES);
}
