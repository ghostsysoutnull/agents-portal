// The four kinds of tokens, each as a count.
export type TokenKinds = {
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
};

// The four kinds of tokens added up.
export function tokenCountOf(spend: TokenKinds): number {
	return (
		spend.inputTokens +
		spend.outputTokens +
		spend.cacheReadTokens +
		spend.cacheCreationTokens
	);
}

export function tokenCountOfUsage(usage: readonly TokenKinds[]): number {
	return usage.reduce((sum, total) => sum + tokenCountOf(total), 0);
}
