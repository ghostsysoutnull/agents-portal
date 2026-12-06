import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { AgentRow } from "../../src/record/agent-rows.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { ProjectTotals } from "../../src/record/totals.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const THIRD = "33333333-3333-4333-8333-333333333333";

const DEVELOPER = { subAgentId: "developer-1", subAgentType: "developer" };
const OTHER_DEVELOPER = {
	subAgentId: "developer-2",
	subAgentType: "developer",
};
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

const SONNET = "claude-sonnet-5-5";
const OPUS = "claude-opus-5-5";
const HAIKU = "claude-haiku-5-5";

const MINUTE = 60_000;

// What one request of `modelRequest` spends.
const ONE_REQUEST = {
	inputTokens: 10,
	outputTokens: 20,
	cacheReadTokens: 30,
	cacheCreationTokens: 40,
	costUsd: 0.25,
};

// More tokens than one request of `modelRequest` has in all.
const MORE_TOKENS = { inputTokens: 500 };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

type ModelRequest = Extract<Report, { kind: "model-request" }>;

// The project AP has no work item, and the sessions 1 and 2, opened at noon by
// the Claude Code sessions FIRST and SECOND.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const claudeCodeSessionId of [FIRST, SECOND]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function minute(minutes: number): Temporal.Instant {
	return noon.add({ minutes });
}

// A model request of 100 tokens on Sonnet at medium effort, under way from one
// minute after noon to another.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function modelRequest(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	more: Partial<ModelRequest> = {},
): ModelRequest {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: minute(to),
		model: SONNET,
		effort: "medium",
		...ONE_REQUEST,
		durationMs: (to - from) * MINUTE,
		...more,
	};
}

// As above, with no effort.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function requestWithNoEffort(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	more: Partial<ModelRequest> = {},
): ModelRequest {
	const { effort: _effort, ...request } = modelRequest(
		claudeCodeSessionId,
		from,
		to,
		more,
	);
	return request;
}

// A tool run of a session, under way from one minute after noon to another,
// by its main agent or by the sub-agent named.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function toolRun(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	subAgent: { readonly subAgentId?: string } = {},
): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId,
		madeAt: minute(to),
		tool: "Bash",
		durationMs: (to - from) * MINUTE,
		inputBytes: 64,
		resultBytes: 11,
		...subAgent,
	};
}

// The reports arrive at minute 20, after all of them were made.
function take(record: Setup, reports: readonly Report[]): void {
	record.atMinute(20);
	record.reports.take(reports);
}

function totalsOf(
	record: Setup,
	from?: Temporal.Instant,
	project = "AP",
): ProjectTotals {
	return record.totals.getOf(project, from);
}

function agentsIn(record: Setup, from?: Temporal.Instant): readonly AgentRow[] {
	return totalsOf(record, from).agents;
}

// Of each row: whether it is the main agent's, its type, model and effort, and
// how many runs it holds.
function whoIn(record: Setup, from?: Temporal.Instant) {
	return agentsIn(record, from).map((row) => [
		row.main,
		row.subAgentType,
		row.model,
		row.effort,
		row.runs,
	]);
}

test("sessions that sent no report are in no row, though each has its main run", () => {
	const record = recordWithSessions();

	assert.deepEqual(agentsIn(record), []);
});

test("a main run's request makes the main agent's row, with its model, effort, spend and working time", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 1, 3)]);

	assert.deepEqual(agentsIn(record), [
		{
			main: true,
			model: SONNET,
			effort: "medium",
			runs: 1,
			...ONE_REQUEST,
			workingMs: 2 * MINUTE,
			workingShare: 1,
			costShare: 1,
		},
	]);
});

test("a sub-agent's request makes the row of its type, which is not the main agent's", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 1, 3, DEVELOPER)]);

	assert.deepEqual(agentsIn(record), [
		{
			subAgentType: "developer",
			model: SONNET,
			effort: "medium",
			runs: 1,
			...ONE_REQUEST,
			workingMs: 2 * MINUTE,
			workingShare: 1,
			costShare: 1,
		},
	]);
});

test("two runs of one type, model and effort are one row, with their sums", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 4, OTHER_DEVELOPER),
	]);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.runs, row.inputTokens, row.costUsd, row.workingMs]),
		[[2, 20, 0.5, 3 * MINUTE]],
	);
});

test("two requests of one run are one run", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 4, DEVELOPER),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("the same sub-agent id in two sessions is two runs", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(SECOND, 1, 2, DEVELOPER),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 2],
	]);
});

test("the main runs of two sessions are one row of the main agent", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 1, 2), modelRequest(SECOND, 1, 2)]);

	assert.deepEqual(whoIn(record), [[true, undefined, SONNET, "medium", 2]]);
});

test("one type on two models is two rows", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 3, { ...OTHER_DEVELOPER, model: OPUS }),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", OPUS, "medium", 1],
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("one type and model at two efforts is two rows", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 3, { ...OTHER_DEVELOPER, effort: "high" }),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "high", 1],
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("a run with requests of two models is in the row of the model that spent more tokens, with the spend of both", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 3, {
			...DEVELOPER,
			model: OPUS,
			...MORE_TOKENS,
		}),
	]);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.model, row.runs, row.inputTokens, row.costUsd]),
		[[OPUS, 1, 510, 0.5]],
	);
});

test("on a tie between two models, a run is in the row of the one whose first request was made earlier", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 2, 3, { ...DEVELOPER, model: OPUS }),
		modelRequest(FIRST, 1, 2, DEVELOPER),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("a run's effort is the one its model spent the most tokens at", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 2, 3, {
			...DEVELOPER,
			effort: "high",
			...MORE_TOKENS,
		}),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "high", 1],
	]);
});

test("on a tie between two efforts, a run has the one whose first request was made earlier", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 2, 3, { ...DEVELOPER, effort: "high" }),
		modelRequest(FIRST, 1, 2, DEVELOPER),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("a run whose model spent the most tokens with no effort has no effort", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		requestWithNoEffort(FIRST, 2, 3, { ...DEVELOPER, ...MORE_TOKENS }),
	]);

	const [row] = agentsIn(record);

	assert.deepEqual(
		[row?.model, row !== undefined && "effort" in row],
		[SONNET, false],
	);
});

test("a sub-agent whose type is not known is in a row with neither main nor a type", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 1, 2, { subAgentId: "developer-1" })]);

	const [row] = agentsIn(record);

	assert.deepEqual(
		[
			row !== undefined && "main" in row,
			row !== undefined && "subAgentType" in row,
			row?.runs,
		],
		[false, false, 1],
	);
});

test("a sub-agent whose type comes on a later report than its first is in the row of that type", () => {
	const record = recordWithSessions();
	take(record, [
		toolRun(FIRST, 1, 2, { subAgentId: DEVELOPER.subAgentId }),
		modelRequest(FIRST, 2, 4, DEVELOPER),
	]);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.subAgentType, row.runs, row.workingMs]),
		[["developer", 1, 3 * MINUTE]],
	);
});

test("a sub-agent with only the report of its end is in no row", () => {
	const record = recordWithSessions();
	take(record, [
		{
			kind: "sub-agent-finished",
			claudeCodeSessionId: FIRST,
			madeAt: minute(4),
			...DEVELOPER,
			model: SONNET,
		},
	]);

	assert.deepEqual(agentsIn(record), []);
});

test("two types that differ by a capital letter are two rows", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, EXPLORE),
		modelRequest(FIRST, 2, 3, {
			subAgentId: "explore-2",
			subAgentType: "explore",
		}),
	]);

	assert.deepEqual(
		agentsIn(record).map((row) => row.subAgentType),
		["Explore", "explore"],
	);
});

test("a sub-agent of the type main has a row apart from the main agent's", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 2, 3, { subAgentId: "main-1", subAgentType: "main" }),
	]);

	assert.deepEqual(whoIn(record), [
		[true, undefined, SONNET, "medium", 1],
		[undefined, "main", SONNET, "medium", 1],
	]);
});

test("a run with a tool run and no request is in a row with no model, tokens and money of 0, and no share of the money", () => {
	const record = recordWithSessions();
	take(record, [toolRun(FIRST, 1, 3)]);

	assert.deepEqual(agentsIn(record), [
		{
			main: true,
			runs: 1,
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheCreationTokens: 0,
			costUsd: 0,
			workingMs: 2 * MINUTE,
			workingShare: 1,
		},
	]);
});

test("with money and no working time, each row has its share of the money and none of the working time", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 2, 2)]);

	const [row] = agentsIn(record);

	assert.deepEqual(
		[
			row?.costShare,
			row?.workingMs,
			row !== undefined && "workingShare" in row,
		],
		[1, 0, false],
	);
});

test("each row has its share of the working time and of the money", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 2, 5, { ...DEVELOPER, costUsd: 0.75 }),
	]);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.workingShare, row.costShare]),
		[
			[0.25, 0.25],
			[0.75, 0.75],
		],
	);
});

test("a request made before the period is not in a row's spend or working time", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 1, 3), modelRequest(FIRST, 11, 12)]);

	const rows = agentsIn(record, minute(10));

	assert.deepEqual(
		rows.map((row) => [row.runs, row.inputTokens, row.costUsd, row.workingMs]),
		[[1, 10, 0.25, MINUTE]],
	);
});

test("a run with nothing in the period is in no row", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 11, 12),
	]);

	assert.deepEqual(whoIn(record, minute(10)), [
		[true, undefined, SONNET, "medium", 1],
	]);
});

test("a request made at the very start of the period is in it", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 10, 10)]);

	const rows = agentsIn(record, minute(10));

	assert.deepEqual(
		rows.map((row) => [row.runs, row.costUsd]),
		[[1, 0.25]],
	);
});

test("work under way at the start of the period counts from the start", () => {
	const record = recordWithSessions();
	take(record, [modelRequest(FIRST, 8, 12)]);

	const rows = agentsIn(record, minute(10));

	assert.deepEqual(
		rows.map((row) => row.workingMs),
		[2 * MINUTE],
	);
});

test("a run with working time in the period and no request in it is in a row, with no spend", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		toolRun(FIRST, 11, 12, DEVELOPER),
	]);

	const rows = agentsIn(record, minute(10));

	assert.deepEqual(
		rows.map((row) => [
			row.subAgentType,
			row.model,
			row.runs,
			row.costUsd,
			row.workingMs,
		]),
		[["developer", SONNET, 1, 0, MINUTE]],
	);
});

test("a run's model is chosen from its usage before the period too", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, {
			...DEVELOPER,
			model: OPUS,
			...MORE_TOKENS,
			costUsd: 1,
		}),
		modelRequest(FIRST, 11, 12, DEVELOPER),
	]);

	const rows = agentsIn(record, minute(10));

	assert.deepEqual(
		rows.map((row) => [row.model, row.costUsd]),
		[[OPUS, 0.25]],
	);
});

test("the tokens of each kind and the money of the rows add up to those of the headline usage", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 2, 3, { ...DEVELOPER, model: OPUS, ...MORE_TOKENS }),
		modelRequest(FIRST, 3, 4, { ...DEVELOPER, model: HAIKU, outputTokens: 7 }),
		modelRequest(SECOND, 1, 2, { ...EXPLORE, model: HAIKU, costUsd: 0.5 }),
	]);

	const { agents, usage } = totalsOf(record);

	assert.deepEqual(spendOf(agents), spendOf(usage));
});

type Spend = typeof ONE_REQUEST;

function spendOf(rows: readonly Spend[]): Spend {
	return {
		inputTokens: sum(rows.map((row) => row.inputTokens)),
		outputTokens: sum(rows.map((row) => row.outputTokens)),
		cacheReadTokens: sum(rows.map((row) => row.cacheReadTokens)),
		cacheCreationTokens: sum(rows.map((row) => row.cacheCreationTokens)),
		costUsd: sum(rows.map((row) => row.costUsd)),
	};
}

function sum(numbers: readonly number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}

test("two sub-agents at work at the same moment each count it, and the session counts it once", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 5, DEVELOPER),
		modelRequest(FIRST, 3, 7, EXPLORE),
	]);

	const { agents, time } = totalsOf(record);

	assert.deepEqual(
		[agents.map((row) => row.workingMs), time.workingMs],
		[[4 * MINUTE, 4 * MINUTE], 6 * MINUTE],
	);
});

test("a main run's request under way when its session took the lead counts whole in the row", () => {
	const record = recordWithSessions();
	take(record, [{ ...modelRequest(FIRST, 0, 2), durationMs: 4 * MINUTE }]);

	const { agents, time } = totalsOf(record);

	assert.deepEqual(
		[agents.map((row) => row.workingMs), time.workingMs],
		[[4 * MINUTE], 2 * MINUTE],
	);
});

test("a sub-agent's request under way when its session took the lead counts whole in the row", () => {
	const record = recordWithSessions();
	take(record, [
		{ ...modelRequest(FIRST, 0, 2, DEVELOPER), durationMs: 4 * MINUTE },
	]);

	const { agents, time } = totalsOf(record);

	assert.deepEqual(
		[agents.map((row) => row.workingMs), time.workingMs],
		[[4 * MINUTE], 2 * MINUTE],
	);
});

test("the rows are ordered main first, then the types by their text, then the sub-agents with no type", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, { subAgentId: "unnamed-1" }),
		modelRequest(FIRST, 2, 3, DEVELOPER),
		modelRequest(FIRST, 3, 4, EXPLORE),
		modelRequest(FIRST, 4, 5),
	]);

	assert.deepEqual(
		whoIn(record).map(([main, subAgentType]) => [main, subAgentType]),
		[
			[true, undefined],
			[undefined, "Explore"],
			[undefined, "developer"],
			[undefined, undefined],
		],
	);
});

test("the rows of one agent are ordered by model, then by effort, with no model and no effort first", () => {
	const record = recordWithSessions();
	const developer = (number: number) => ({
		subAgentId: `developer-${number}`,
		subAgentType: "developer",
	});
	take(record, [
		modelRequest(FIRST, 1, 2, developer(1)),
		requestWithNoEffort(FIRST, 2, 3, developer(2)),
		modelRequest(FIRST, 3, 4, { ...developer(3), model: OPUS }),
		// Session 2's main run has no request, so it has no model.
		toolRun(SECOND, 4, 5),
		modelRequest(FIRST, 5, 6),
	]);

	assert.deepEqual(
		whoIn(record).map(([main, , model, effort]) => [main, model, effort]),
		[
			[true, undefined, undefined],
			[true, SONNET, "medium"],
			[undefined, OPUS, "medium"],
			[undefined, SONNET, undefined],
			[undefined, SONNET, "medium"],
		],
	);
});

test("another project's runs are in no row of this one", () => {
	const record = recordWithSessions();
	record.projects.create({ key: "XX", name: "Another project" }, api);
	record.sessions.open({
		project: "XX",
		agent: "Claude Code",
		claudeCodeSessionId: THIRD,
	});
	take(record, [modelRequest(THIRD, 1, 2)]);

	assert.deepEqual(
		[agentsIn(record).length, totalsOf(record, undefined, "XX").agents.length],
		[0, 1],
	);
});

test("what was spent on an archived work item stays in its run's row", () => {
	const record = recordWithSessions();
	const task = record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	const other = record.workItems.create(
		{ project: "AP", kind: "task", title: "Another task", description: "" },
		api,
	);
	record.atMinute(1);
	record.claims.begin({ item: task, session: 1 });
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 2, 4, DEVELOPER)]);
	record.claims.begin({ item: other, session: 1 });
	record.archive.archiveWorkItem(task, api);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.subAgentType, row.costUsd, row.workingMs]),
		[["developer", 0.25, 2 * MINUTE]],
	);
});

test("on a tie between two models first asked at the same moment, a run is in the row of the one the log recorded first", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 1, 2, { ...DEVELOPER, model: OPUS }),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("on a tie between two efforts first asked at the same moment, a run has the one the log recorded first", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2, DEVELOPER),
		modelRequest(FIRST, 1, 2, { ...DEVELOPER, effort: "high" }),
	]);

	assert.deepEqual(whoIn(record), [
		[undefined, "developer", SONNET, "medium", 1],
	]);
});

test("a sub-agent whose id is the text undefined does not lend its working time to the main agent", () => {
	const record = recordWithSessions();
	take(record, [
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 2, 6, {
			subAgentId: "undefined",
			subAgentType: "developer",
		}),
	]);

	const rows = agentsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.main, row.workingMs]),
		[
			[true, MINUTE],
			[undefined, 4 * MINUTE],
		],
	);
});
