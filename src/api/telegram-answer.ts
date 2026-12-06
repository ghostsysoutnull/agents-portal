import type { ConnectionReading } from "../telegram/connection.ts";

// Where Telegram stands for a project, as the API answers it. The bot's user
// name, without the "@", only when the portal is connected; since when the
// switch is on, only while it is on.
export type TelegramAnswer = {
	readonly connected: boolean;
	readonly on: boolean;
	readonly onSince?: Temporal.Instant;
	readonly bot?: string;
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
