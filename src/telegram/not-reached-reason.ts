// The longest code of a thrown fault that a reason holds, in characters.
const LONGEST_CODE = 40;

// A code such as ECONNREFUSED. A bot's key has a ":", so it never passes.
const CODE_PATTERN = new RegExp(`^[A-Z0-9_]{1,${LONGEST_CODE}}$`);

const MILLISECONDS_IN_A_SECOND = 1000;

// Where a call stood when it failed: the whole time it was given, and the
// status of its answer once an answer began.
export type CallMoment = {
	readonly limit: Temporal.Duration;
	readonly status?: number;
};

// Why a call did not reach Telegram, in fixed words. Nothing of the fault is
// written but a code that passes the check: its message or its stack may
// quote the call's address, which holds the bot's key.
export function reasonOf(fault: unknown, moment: CallMoment): string {
	if (propertyOf(fault, "name") === "TimeoutError") {
		return `no answer within ${secondsOf(moment.limit)} s`;
	}
	if (moment.status === undefined) {
		return connectionFailed(fault);
	}
	return unreadableAnswer(moment.status);
}

// An answer began and could not be used.
export function unreadableAnswer(status: number): string {
	return `the answer could not be read (HTTP ${status})`;
}

// Such as 10, 0.05 or 1.05: as JavaScript writes the number.
function secondsOf(limit: Temporal.Duration): string {
	return String(limit.total("milliseconds") / MILLISECONDS_IN_A_SECOND);
}

function connectionFailed(fault: unknown): string {
	const code = findCode(fault);
	return code === undefined
		? "the connection failed"
		: `the connection failed (${code})`;
}

// The first code that passes the check: on the fault, then on its cause, then
// on each of its cause's errors in order.
function findCode(fault: unknown): string | undefined {
	const cause = propertyOf(fault, "cause");
	const holders = [fault, cause, ...listOf(propertyOf(cause, "errors"))];
	return holders.map((holder) => propertyOf(holder, "code")).find(isCode);
}

// The entries of a list, and none of anything else or of a list that throws
// when it is read.
function listOf(value: unknown): readonly unknown[] {
	try {
		return Array.isArray(value) ? [...value] : [];
	} catch {
		return [];
	}
}

function isCode(value: unknown): value is string {
	return typeof value === "string" && CODE_PATTERN.test(value);
}

// A fault's part that throws when it is read counts as not there: what it
// throws may quote the call's address too.
function propertyOf(value: unknown, key: string): unknown {
	try {
		return typeof value === "object" && value !== null
			? (value as Record<string, unknown>)[key]
			: undefined;
	} catch {
		return undefined;
	}
}
