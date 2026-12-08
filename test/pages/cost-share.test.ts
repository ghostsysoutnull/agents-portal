import assert from "node:assert/strict";
import { test } from "node:test";
import type { PricedUsageTotal } from "../../src/pages/activity-answer.ts";
import { costSection } from "../../src/pages/cost-section.ts";
import type { RunOnWorkItem } from "../../src/pages/item-answer.ts";
import { noon } from "./item-answers.ts";

function usage(costUsd: number, model = "claude-opus-5-5"): PricedUsageTotal {
	return {
		model,
		inputTokens: 1000,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd,
	};
}

function run(
	subAgentType: string | undefined,
	...totals: PricedUsageTotal[]
): RunOnWorkItem {
	const subAgent =
		subAgentType === undefined
			? {}
			: { subAgentId: subAgentType, subAgentType };
	return {
		session: 1,
		startedAt: noon,
		usage: totals,
		workingMs: 0,
		...subAgent,
	};
}

// The cells of Share, in the order of the runs.
function sharesOf(runs: RunOnWorkItem[]): string[] {
	const section = costSection("AP", { runs, claims: [] }).toString();
	return [...section.matchAll(/<td class="share">(.*?)<\/td>/g)].map(
		([, share]) => share ?? "",
	);
}

function figureOf(share: string): string {
	return share.replace(/<[^>]*>/g, "").trim();
}

test("a run's share is its money as a part of the total, in whole percent", () => {
	const shares = sharesOf([
		run(undefined, usage(3)),
		run("reviewer", usage(1)),
	]);

	assert.deepEqual(shares.map(figureOf), ["75%", "25%"]);
});

test("a share of a half is rounded upward", () => {
	const shares = sharesOf([
		run(undefined, usage(1)),
		run("reviewer", usage(7)),
	]);

	assert.deepEqual(shares.map(figureOf), ["13%", "88%"]);
});

test("a half that floating point holds a hair under is still rounded upward", () => {
	const shares = sharesOf([
		run(undefined, usage(0.285)),
		run("reviewer", usage(0.715)),
	]);

	assert.deepEqual(shares.map(figureOf), ["29%", "72%"]);
});

test("a share is counted from the money as the answer has it, not from its two decimals", () => {
	const shares = sharesOf([
		run(undefined, usage(0.004)),
		run("reviewer", usage(0.006)),
	]);

	assert.deepEqual(shares.map(figureOf), ["40%", "60%"]);
});

test("a run of several models has one share, for the run", () => {
	const shares = sharesOf([
		run(undefined, usage(1), usage(1, "claude-haiku-5-5")),
		run("reviewer", usage(2)),
	]);

	assert.deepEqual(shares.map(figureOf), ["50%", "50%"]);
});

test("a share has a bar filled that far, in the colour of the run's mark", () => {
	const [share] = sharesOf([
		run("developer", usage(3)),
		run("reviewer", usage(1)),
	]);

	assert.equal(
		share,
		'<span class="bar"><span class="bar-filled blue" style="width:75%"></span></span> 75%',
	);
});

test("when the total money is zero, every share is empty", () => {
	const shares = sharesOf([
		run(undefined, usage(0)),
		run("reviewer", usage(0)),
	]);

	assert.deepEqual(shares, ["", ""]);
});
