import { isBefore } from "./is-before.ts";
import type { ModelAndEffort } from "./model-choice.ts";
import { chooseModelAndEffort } from "./model-choice.ts";
import type { RunAsRead } from "./run-reading.ts";
import type { UsageEntry } from "./runs.ts";
import { Stretches } from "./stretches.ts";
import { sum } from "./sum.ts";
import { addedSpend, type Spend, spendOf } from "./usage-totals.ts";
import { stretchesSince, type WorkReading } from "./work-reading.ts";

// What the runs of one agent, model and effort spent in a period. The agent
// is the main agent, a type of sub-agent, or sub-agents of no known type.
// The shares are absent when what they divide by is 0.
export type AgentRow = ModelAndEffort &
	Spend & {
		readonly main?: true;
		readonly subAgentType?: string;
		readonly runs: number;
		readonly workingMs: number;
		readonly workingShare?: number;
		readonly costShare?: number;
	};

// The rows of the runs in the period: those with a request made in it or
// working time in it. A run's model and effort come from all its usage.
export function agentRowsOf(
	work: WorkReading,
	from?: Temporal.Instant,
): readonly AgentRow[] {
	const rows = new Map<string, AgentRow>();
	for (const run of work.runs) {
		const underWay = stretchesSince(run.underWay, from);
		const row = rowOfRun(run, usageSince(run.usage, from), underWay);
		if (row !== undefined) {
			const key = JSON.stringify([
				row.main,
				row.subAgentType,
				row.model,
				row.effort,
			]);
			const sameRow = rows.get(key);
			rows.set(key, sameRow === undefined ? row : addedUp(sameRow, row));
		}
	}
	return withShares([...rows.values()].sort(byAgentModelAndEffort));
}

// Nothing for a run with no usage and no working time in the period.
function rowOfRun(
	run: RunAsRead,
	usage: readonly UsageEntry[],
	underWay: RunAsRead["underWay"],
): AgentRow | undefined {
	const workingMs = new Stretches(underWay).lengthMs();
	if (usage.length === 0 && workingMs === 0) {
		return undefined;
	}
	return {
		...agentOf(run),
		...chooseModelAndEffort(run.usage),
		runs: 1,
		...spendOf(usage),
		workingMs,
	};
}

function agentOf(run: RunAsRead): Pick<AgentRow, "main" | "subAgentType"> {
	if (run.subAgentId === undefined) {
		return { main: true };
	}
	return run.subAgentType === undefined
		? {}
		: { subAgentType: run.subAgentType };
}

function usageSince(
	usage: readonly UsageEntry[],
	from?: Temporal.Instant,
): UsageEntry[] {
	return usage.filter(
		(entry) => from === undefined || !isBefore(entry.madeAt, from),
	);
}

function addedUp(row: AgentRow, other: AgentRow): AgentRow {
	return {
		...row,
		runs: row.runs + other.runs,
		...addedSpend(row, other),
		workingMs: row.workingMs + other.workingMs,
	};
}

function withShares(rows: readonly AgentRow[]): readonly AgentRow[] {
	const workingMs = sum(rows.map((row) => row.workingMs));
	const costUsd = sum(rows.map((row) => row.costUsd));
	return rows.map((row) => ({
		...row,
		...(workingMs > 0 ? { workingShare: row.workingMs / workingMs } : {}),
		...(costUsd > 0 ? { costShare: row.costUsd / costUsd } : {}),
	}));
}

// The main agent, then the types of sub-agent, then those with no type.
function byAgentModelAndEffort(one: AgentRow, other: AgentRow): number {
	return (
		rankOf(one) - rankOf(other) ||
		compareText(one.subAgentType, other.subAgentType) ||
		compareText(one.model, other.model) ||
		compareText(one.effort, other.effort)
	);
}

function rankOf(row: AgentRow): number {
	if (row.main) {
		return 0;
	}
	return row.subAgentType === undefined ? 2 : 1;
}

// By the codes of the characters, with no text before any text.
function compareText(one?: string, other?: string): number {
	if (one === other) {
		return 0;
	}
	if (one === undefined || (other !== undefined && one < other)) {
		return -1;
	}
	return 1;
}
