import type { ConnectionReading } from "../telegram/connection.ts";

// Where Telegram stands for a project, as the API answers it. The bot's user
// name, without the "@", only when the portal is connected.
export type TelegramAnswer = {
	readonly connected: boolean;
	readonly on: boolean;
	readonly bot?: string;
};

export function telegramAnswer(
	reading: ConnectionReading,
	isOn: boolean,
): TelegramAnswer {
	return reading.kind === "connected"
		? { connected: true, on: isOn, bot: reading.connection.bot }
		: { connected: false, on: isOn };
}
