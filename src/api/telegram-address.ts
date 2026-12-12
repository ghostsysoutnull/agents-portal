import type { Hono } from "hono";
import { z } from "zod";
import type { Logger } from "../logging/logger.ts";
import type { Project } from "../record/projects.ts";
import { notReachedLine, refusedLine } from "../telegram/call-failure-lines.ts";
import type { ConnectionReading } from "../telegram/connection.ts";
import {
	type FormattedText,
	joined,
	plain,
	styled,
} from "../telegram/formatted-text.ts";
import type { NotReachedTimes } from "../telegram/not-reached-times.ts";
import {
	type CallEnding,
	TELEGRAM_REPLY_WAIT,
	TelegramApi,
} from "../telegram/telegram-api.ts";
import { TelegramNotConnectedError } from "../telegram/telegram-not-connected-error.ts";
import type { TelegramSetup } from "../telegram/telegram-setup.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { telegramAnswer } from "./telegram-answer.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

const SwitchTurnInput = z.object({
	on: z.boolean(),
	session: sessionNumber.optional(),
});

// What became of the message of a turn: "none" when no call was made.
type MessageOutcome = "sent" | "refused" | "not-reached" | "none";

const OUTCOME_OF_CALL: Readonly<
	Record<CallEnding<unknown>["kind"], MessageOutcome>
> = {
	answered: "sent",
	refused: "refused",
	"not reached": "not-reached",
};

// A turn that changed the switch, with the project's key and name for its
// message.
type ProjectTurn = { readonly on: boolean; readonly project: Project };

export type TelegramAddressSetup = {
	readonly record: PortalRecord;
	readonly telegram: TelegramSetup;
	readonly notReached: NotReachedTimes;
	readonly logger: Logger;
};

// Turns Telegram on or off for a project, and tells the connection's chat.
export class TelegramAddress {
	readonly #record: PortalRecord;
	readonly #telegram: TelegramSetup;
	readonly #notReached: NotReachedTimes;
	readonly #logger: Logger;

	constructor({ record, telegram, notReached, logger }: TelegramAddressSetup) {
		this.#record = record;
		this.#telegram = telegram;
		this.#notReached = notReached;
		this.#logger = logger;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.post(
			"/projects/:project/telegram",
			takes({ body: SwitchTurnInput }),
			(context) => this.#turn(context),
		);
	}

	// The turn is recorded before its message is sent, and stays when the
	// message fails.
	async #turn(context: ProjectContext): Promise<Response> {
		const { on, session } = await readBody(context, SwitchTurnInput);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = this.#record.projects.get(context.req.param("project"));
		const reading = this.#readConnectionToTurn(on);
		const { telegramSwitch } = this.#record;
		const turn = { project: project.key, on };
		const changed = telegramSwitch.turn(turn, actorFor(session));
		// Read before the message is sent: a later turn is not in this answer.
		const onSince = telegramSwitch.onSince(project.key);
		const message = changed
			? await this.#tell(reading, { on, project })
			: "none";
		return answer(context, {
			telegram: telegramAnswer(reading, onSince),
			changed,
			message,
		});
	}

	// Turning off is never refused for the connection, so that a switch that
	// is on can be turned off when the connection is gone.
	#readConnectionToTurn(on: boolean): ConnectionReading {
		const reading = this.#telegram.connectionFile.read();
		if (on && reading.kind !== "connected") {
			throw new TelegramNotConnectedError();
		}
		return reading;
	}

	// No call is made with no connection. The time since when Telegram is not
	// reached is taken away before the try, so that a time from before a turn
	// off never comes back.
	async #tell(
		reading: ConnectionReading,
		{ on, project }: ProjectTurn,
	): Promise<MessageOutcome> {
		this.#notReached.forget(project.key);
		if (reading.kind !== "connected") {
			return "none";
		}
		const { token, chat } = reading.connection;
		const bot = new TelegramApi({
			apiUrl: this.#telegram.apiUrl,
			token,
			replyWait: TELEGRAM_REPLY_WAIT,
		});
		const { text, entities } = switchedText(on, project);
		const ending = await bot.sendMessage(chat, text, entities);
		this.#notReached.noteTry(project.key, ending);
		this.#logFailure(ending, project.key);
		return OUTCOME_OF_CALL[ending.kind];
	}

	// The line names the project and never the bot's key or the address.
	#logFailure(ending: CallEnding<unknown>, key: string): void {
		if (ending.kind === "refused") {
			this.#logger.log(refusedLine(key, ending));
		} else if (ending.kind === "not reached") {
			this.#logger.log(notReachedLine(key, ending));
		}
	}
}

// Such as "Telegram is on for AP, Agents Portal.", with the project's key and
// name in bold.
export function switchedText(
	on: boolean,
	{ key, name }: Project,
): FormattedText {
	return joined(
		[
			plain(`Telegram is ${on ? "on" : "off"} for `),
			styled("bold", `${key}, ${name}`),
			plain("."),
		],
		"",
	);
}
