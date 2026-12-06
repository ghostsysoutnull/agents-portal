import type { ConnectionReading } from "../telegram/connection.ts";

// Where Telegram stands for a project, as the API answers it. The bot's user
// name, without the "@", only when the portal is connected; since when the
// switch is on, only while it is on; since when the project's tries do not
// reach Telegram, only in the Activity answer, while it is connected and on.
export type TelegramAnswer = {
	readonly connected: boolean;
	readonly on: boolean;
	readonly onSince?: Temporal.Instant;
	readonly bot?: string;
	readonly notReachedSince?: Temporal.Instant;
};

// A switch is on exactly when it has a time it is on since.
export function telegramAnswer(
	reading: ConnectionReading,
	onSince: Temporal.Instant | undefined,
): TelegramAnswer {
	const switchNow =
		onSince === undefined ? { on: false } : { on: true, onSince };
	return reading.kind === "connected"
		? { connected: true, ...switchNow, bot: reading.connection.bot }
		: { connected: false, ...switchNow };
}

// Left out unless a time is set and the project is both connected and on.
export function withNotReachedSince(
	telegram: TelegramAnswer,
	notReachedSince: Temporal.Instant | undefined,
): TelegramAnswer {
	return telegram.connected && telegram.on && notReachedSince !== undefined
		? { ...telegram, notReachedSince }
		: telegram;
}
