import assert from "node:assert/strict";
import { test } from "node:test";
import type { UsageEntry } from "../../src/record/runs.ts";
import { totalsByModelAndEffort } from "../../src/record/usage-totals.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

function entry(more: Partial<UsageEntry> = {}): UsageEntry {
	return {
		madeAt: noon,
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		...more,
	};
}

test("no usage has no totals", () => {
	assert.deepEqual(totalsByModelAndEffort([]), []);
});

test("usage of one model and effort adds up to one total", () => {
	const totals = totalsByModelAndEffort([entry(), entry({ costUsd: 0.5 })]);

	assert.deepEqual(totals, [
		{
			model: "claude-sonnet-5-5",
			effort: "medium",
			requests: 2,
			inputTokens: 20,
			outputTokens: 40,
			cacheReadTokens: 60,
			cacheCreationTokens: 80,
			costUsd: 0.75,
		},
	]);
});

test("usage of two models is kept apart, in the order they first appear", () => {
	const totals = totalsByModelAndEffort([
		entry({ model: "claude-haiku-5-5" }),
		entry(),
		entry({ model: "claude-haiku-5-5" }),
	]);

	assert.deepEqual(
		totals.map((total) => [total.model, total.requests]),
		[
			["claude-haiku-5-5", 2],
			["claude-sonnet-5-5", 1],
		],
	);
});

test("usage of two efforts of one model is kept apart", () => {
	const totals = totalsByModelAndEffort([entry(), entry({ effort: "high" })]);

	assert.deepEqual(
		totals.map((total) => [total.effort, total.requests]),
		[
			["medium", 1],
			["high", 1],
		],
	);
});

test("usage with no effort has a total of its own, with no effort", () => {
	const { effort: _effort, ...withoutEffort } = entry();

	const totals = totalsByModelAndEffort([entry(), withoutEffort]);

	assert.deepEqual(
		totals.map((total) => ["effort" in total, total.requests]),
		[
			[true, 1],
			[false, 1],
		],
	);
});

test("the work item of the usage is not part of a total", () => {
	const [total] = totalsByModelAndEffort([entry({ item: "AP-1" })]);

	assert.equal("item" in (total ?? {}), false);
});
