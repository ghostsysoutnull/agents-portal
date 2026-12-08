import type { NotReached, Refusal } from "./telegram-api.ts";

// The log's lines of a call to Telegram that failed, for a turn of the
// switch, for a pass, for a question and for the reader alike. No line holds
// the bot's key or the address of a call.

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

// A question of a project, by its key and the question's number.
export type ProjectQuestion = {
	readonly project: string;
	readonly question: number;
};

// A question is not sent again once it was refused.
export function questionRefusedLine(
	{ project, question }: ProjectQuestion,
	{ errorCode, description }: Refusal,
): string {
	return `Telegram refused question ${question} for ${project}: ${errorCode} ${description}`;
}

// Telegram's "message is not modified" is such a refusal too. The change is
// not tried again.
export function changeRefusedLine(
	{ project, question }: ProjectQuestion,
	{ errorCode, description }: Refusal,
): string {
	return `Telegram refused the change of question ${question} for ${project}: ${errorCode} ${description}`;
}

function whyNotReached(failure: NotReached | Refusal): string {
	return failure.kind === "refused"
		? `refused with ${failure.errorCode}`
		: `${failure.reason}, after ${failure.elapsedMilliseconds} ms`;
}

// A call of the reader that failed. It is no project's, so it is logged
// once for a run of failures.
export function readingFailedLine(failure: NotReached | Refusal): string {
	return `Reading from Telegram failed: ${whatFailed(failure)}`;
}

// A call that answered a tap or a message. It is not made again.
export function replyNotTakenLine(
	updateId: number,
	failure: NotReached | Refusal,
): string {
	return `Telegram did not take the reply to update ${updateId}: ${whatFailed(failure)}`;
}

function whatFailed(failure: NotReached | Refusal): string {
	return failure.kind === "refused"
		? `refused, ${failure.errorCode} ${failure.description}`
		: `not reached, ${failure.reason}`;
}
