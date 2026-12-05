import assert from "node:assert/strict";
import { test } from "node:test";
import { countText, tokensFigure } from "../../src/pages/tokens-figure.ts";

function usageTotal(model: string, tokens: number) {
	return {
		model,
		inputTokens: tokens,
		outputTokens: tokens * 2,
		cacheReadTokens: tokens * 3,
		cacheCreationTokens: tokens * 4,
	};
}

test("a count has its thousands separated", () => {
	assert.equal(countText(1234567), "1,234,567");
});

test("the tokens are one figure, the sum of the four kinds, with the kinds on demand", () => {
	const usage = [usageTotal("one", 100), usageTotal("other", 1000)];

	const figure = tokensFigure(usage);

	assert.equal(
		figure.toString(),
		'<span title="input 1,100, output 2,200, cache read 3,300, cache creation 4,400">11,000</span>',
	);
});

test("no usage is no tokens", () => {
	assert.match(tokensFigure([]).toString(), />0</);
});
