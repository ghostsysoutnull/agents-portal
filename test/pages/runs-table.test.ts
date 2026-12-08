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

// What the column "Running or finished" says of the one run given.
function stateOf(run: RunAnswer): string {
	const state = /<td class="time">[^<]*<\/td><td>(.*?)<\/td>/.exec(
		runsOf([run]),
	);
	return (state?.[1] ?? "").replace(/<[^>]*>/g, "");
}

function finishedRun(startedAt: string, finishedAt: string): RunAnswer {
	return { startedAt, finishedAt, usage: [] };
}

test("a running run has the green mark running, and how long it has run", () => {
	const markup = runsOf([mainRun]);

	assert.match(
		markup,
		/<td><span class="mark green">running<\/span> for 1 h 0 min<\/td>/,
	);
});

// What the column "Run" of the one run given holds.
function runCellOf(run: RunAnswer): string {
	return /<tr><td>(.*?)<\/td>/.exec(runsOf([run]))?.[1] ?? "";
}

test("the main agent's run is the mark main, in violet", () => {
	assert.equal(runCellOf(mainRun), '<span class="mark violet">main</span>');
});

test("a sub-agent's run is the mark of its type", () => {
	assert.equal(
		runCellOf(subAgentRun("one")),
		'<span class="mark amber">reviewer</span>',
	);
});

test("a sub-agent's run of a type that is not known is the grey mark sub-agent", () => {
	const run: RunAnswer = { subAgentId: "one", startedAt: asOf, usage: [] };

	assert.equal(runCellOf(run), '<span class="mark grey">sub-agent</span>');
});

test("a finished run says when it finished and how long it ran", () => {
	const run = finishedRun("2026-12-04T11:20:00Z", "2026-12-04T11:24:23Z");

	assert.equal(stateOf(run), "finished 11:24:23, ran 4 min");
});

test("a run of under a minute reads its seconds", () => {
	const run = finishedRun("2026-12-04T11:20:00Z", "2026-12-04T11:20:12.900Z");

	assert.equal(stateOf(run), "finished 11:20:12, ran 12 s");
});

test("a run of hours reads its hours and minutes", () => {
	const run = finishedRun("2026-12-04T09:15:00Z", "2026-12-04T11:20:00Z");

	assert.equal(stateOf(run), "finished 11:20:00, ran 2 h 5 min");
});

test("a run whose end is its start ran 0 s", () => {
	const run = finishedRun("2026-12-04T11:20:00Z", "2026-12-04T11:20:00Z");

	assert.equal(stateOf(run), "finished 11:20:00, ran 0 s");
});

test("a run whose end is before its start ran 0 s", () => {
	const run = finishedRun("2026-12-04T11:20:05Z", "2026-12-04T11:20:00Z");

	assert.equal(stateOf(run), "finished 11:20:00, ran 0 s");
});

test("a running run that started after the time of the answer has run 0 s", () => {
	const run: RunAnswer = { startedAt: "2026-12-04T12:00:05Z", usage: [] };

	assert.equal(stateOf(run), "running for 0 s");
});

test("a run with no report says how long it has run, before its cell of no data", () => {
	const markup = runsOf([mainRun]);

	assert.equal(stateOf(mainRun), "running for 1 h 0 min");
	assert.match(
		markup,
		/for 1 h 0 min<\/td><td class="muted" colspan="5">no data<\/td>/,
	);
});

test("a running run that started at the time of the answer has run 0 s", () => {
	const run: RunAnswer = { startedAt: asOf, usage: [] };

	assert.equal(stateOf(run), "running for 0 s");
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
			running.match(/<tr><td><span class="mark /g)?.length,
			/<summary>2 finished runs<\/summary>/.test(fold),
			fold.match(/<tr><td><span class="mark amber">reviewer<\/span><\/td>/g)
				?.length,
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

const MONEY_HEADING =
	'<th class="number">Tokens</th><th class="number">Money (estimate)</th></tr></thead>';

test("the table of the running runs has the column of money last", () => {
	const [running] = partsOf(runsOf([mainRun]));

	assert.ok(running.includes(MONEY_HEADING));
});

test("the folded table of the finished runs has the column of money last", () => {
	const [, fold] = partsOf(
		runsOf([mainRun, subAgentRun("one", "2026-12-04T11:20:00Z")]),
	);

	assert.ok(fold.includes(MONEY_HEADING));
});

function priced(costUsd: number, model = "claude-opus-5-5") {
	return {
		model,
		inputTokens: 1,
		outputTokens: 1,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd,
	};
}

// The last cell of the row of the one run that reported with the usage given.
function moneyCellOf(usage: RunAnswer["usage"]): string {
	const markup = runsOf([{ ...mainRun, lastReportAt: asOf, usage }]);
	const cell = /(<td[^>]*>[^<]*<\/td>)<\/tr>/.exec(markup);
	return cell?.[1] ?? "";
}

test("a run's money with one model is its cost", () => {
	assert.equal(moneyCellOf([priced(3.52)]), '<td class="number">$3.52</td>');
});

test("a run's money with two models is one figure, their sum", () => {
	const cell = moneyCellOf([priced(3.5), priced(0.02, "claude-haiku-5-5")]);

	assert.equal(cell, '<td class="number">$3.52</td>');
});

test("a run that reported and has no usage reads $0.00 beside its tokens 0", () => {
	const markup = runsOf([{ ...mainRun, lastReportAt: asOf, usage: [] }]);

	assert.match(
		markup,
		/<td class="number"><span[^>]*>0<\/span><\/td><td class="number">\$0\.00<\/td><\/tr>/,
	);
});

test("a run at work again counts running for from its start again, and keeps its first start in its clock time", () => {
	const run: RunAnswer = {
		startedAt: "2026-12-04T10:00:00Z",
		startedAgainAt: "2026-12-04T11:59:00Z",
		usage: [],
	};

	assert.equal(stateOf(run), "running for 1 min");
	assert.match(runsOf([run]), /<td class="time">10:00:00<\/td>/);
});
