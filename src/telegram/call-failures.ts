import { ConnectFailedError } from "./connect-failed-error.ts";
import type { CallEnding, Refusal } from "./telegram-api.ts";

// What connect says when a call of one of its steps fails.
export type CallFailures = {
	refused(refusal: Refusal): string;
	readonly notReached: string;
};

const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const CONFLICT = 409;

const NOT_REACHED = "Telegram could not be reached.";

function telegramRefused({ description }: Refusal): string {
	return `Telegram refused: ${description}.`;
}

export const KEY_CHECK_FAILURES: CallFailures = {
	refused: (refusal) =>
		[UNAUTHORIZED, NOT_FOUND].includes(refusal.errorCode)
			? "Telegram does not know this key."
			: telegramRefused(refusal),
	notReached: NOT_REACHED,
};

export const UPDATES_FAILURES: CallFailures = {
	refused: (refusal) =>
		refusal.errorCode === CONFLICT
			? "Another program is reading this bot's messages."
			: telegramRefused(refusal),
	notReached: NOT_REACHED,
};

export const SENDING_FAILURES: CallFailures = {
	refused: ({ description }) =>
		`The message could not be sent: ${description}.`,
	notReached: `The message could not be sent: ${NOT_REACHED}`,
};

// The call's result, or the ending of connect with the line for its failure.
export function resultOf<Result>(
	ending: CallEnding<Result>,
	failures: CallFailures,
): Result {
	if (ending.kind === "answered") {
		return ending.result;
	}
	throw new ConnectFailedError(
		ending.kind === "refused" ? failures.refused(ending) : failures.notReached,
	);
}
