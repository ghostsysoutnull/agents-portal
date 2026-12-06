import type { NotReached, Refusal } from "./telegram-api.ts";

// The log's lines of a message to Telegram that failed, for a turn of the
// switch and for a pass alike. No line holds the bot's key or the address of
// a call.

// A pass takes a refusal for too many messages as not reached.
export function notReachedLine(
	project: string,
	failure: NotReached | Refusal,
): string {
	return `Telegram was not reached for ${project}: ${whyNotReached(failure)}`;
}

export function refusedLine(
	project: string,
	{ errorCode, description }: Refusal,
): string {
	return `Telegram refused the message for ${project}: ${errorCode} ${description}`;
}

function whyNotReached(failure: NotReached | Refusal): string {
	return failure.kind === "refused"
		? `refused with ${failure.errorCode}`
		: `${failure.reason}, after ${failure.elapsedMilliseconds} ms`;
}
