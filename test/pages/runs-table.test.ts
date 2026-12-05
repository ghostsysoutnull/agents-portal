import assert from "node:assert/strict";
import { test } from "node:test";
import type { RunAnswer } from "../../src/pages/activity-answer.ts";
import { RunsTable } from "../../src/pages/runs-table.ts";
import { TimeText } from "../../src/pages/time-text.ts";

const asOf = "2026-12-04T12:00:00Z";
const SESSION = 7;

const mainRun: RunAnswer = { startedAt: "2026-12-04T11:00:00Z", usage: [] };

function subAgentRun(id: string, finishedAt?: string): RunAnswer {
	return {
		subAgentId: id,
		subAgentType: "reviewer",
		startedAt: "2026-12-04T11:10:00Z",
		usage: [],
		...(finishedAt === undefined ? {} : { finishedAt }),
	};
}

function runsOf(runs: readonly RunAnswer[]): string {
	return new RunsTable(new TimeText("UTC", asOf))
		.render(SESSION, runs)
		.toString();
}

// The markup before the fold, and the fold, empty when there is none.
function partsOf(markup: string): readonly [string, string] {
	const foldAt = markup.indexOf("<details");
	return foldAt === -1
		? [markup, ""]
		: [markup.slice(0, foldAt), markup.slice(foldAt)];
}

test("a running run has the green mark running", () => {
	const markup = runsOf([mainRun]);

	assert.match(markup, /<td><span class="mark green">running<\/span><\/td>/);
});

test("the finished runs are folded under their count, and the running ones are not", () => {
	const [running, fold] = partsOf(
		runsOf([
			mainRun,
			subAgentRun("one", "2026-12-04T11:20:00Z"),
			subAgentRun("two", "2026-12-04T11:30:00Z"),
			subAgentRun("three"),
		]),
	);

	assert.deepEqual(
		[
			running.match(/<tr><td>/g)?.length,
			/<summary>2 finished runs<\/summary>/.test(fold),
			fold.match(/<tr><td>reviewer<\/td>/g)?.length,
			/finished 11:20:00[\s\S]*finished 11:30:00/.test(fold),
		],
		[2, true, 2, true],
	);
});

test("one finished run is counted as one run", () => {
	const markup = runsOf([mainRun, subAgentRun("one", "2026-12-04T11:20:00Z")]);

	assert.match(markup, /<summary>1 finished run<\/summary>/);
});

test("with only running runs there is no fold", () => {
	const markup = runsOf([mainRun, subAgentRun("one")]);

	assert.doesNotMatch(markup, /<details/);
});

test("the fold is named after its session, so that it is the same fold at the next update", () => {
	const markup = runsOf([mainRun, subAgentRun("one", "2026-12-04T11:20:00Z")]);

	assert.match(markup, /<details id="finished-runs-of-session-7">/);
});
