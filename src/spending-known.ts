// A spending with its live sessions, as far as the rule below needs it: the
// API and the pages each give it their own answer.
export type SpendingInView = {
	readonly spending: {
		readonly now: { readonly requests: number };
		readonly trace: readonly unknown[];
	};
	// A session's spending is there only when it has made a model request.
	readonly sessions: readonly { readonly spending?: unknown }[];
};

// Nothing of the spending is known when no request was made in the last 60
// seconds, none in the window, and no live session has made one at all.
export function isSpendingKnown({
	spending,
	sessions,
}: SpendingInView): boolean {
	return (
		spending.now.requests > 0 ||
		spending.trace.length > 0 ||
		sessions.some((session) => session.spending !== undefined)
	);
}
