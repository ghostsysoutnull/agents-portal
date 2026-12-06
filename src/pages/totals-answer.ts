import type { PricedUsageTotal, WorkItemKind } from "./activity-answer.ts";
import type { ReworkAnswer, WorkItemStatus } from "./item-answer.ts";

// What GET /projects/{project}/totals answers, as the Quality page reads it:
// times are text, and only the fields the page shows are named.

export type Spend = {
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
	readonly costUsd: number;
};

export type ModelAndEffort = {
	readonly model?: string;
	readonly effort?: string;
};

export type WorkItemRowAnswer = ModelAndEffort &
	Spend & {
		readonly kind: WorkItemKind;
		readonly itemsDone: number;
		readonly mixedItems: number;
		readonly workingMs: number;
		readonly elapsedMs: number;
		readonly defectsCaused: number;
	};

// The shares are there only when what they divide by is above 0.
export type AgentRowAnswer = ModelAndEffort &
	Spend & {
		readonly main?: true;
		readonly subAgentType?: string;
		readonly runs: number;
		readonly workingMs: number;
		readonly workingShare?: number;
		readonly costShare?: number;
	};

export type DefectRowAnswer = {
	readonly id: string;
	readonly title: string;
	readonly status: WorkItemStatus;
	readonly foundAt: string;
	readonly time: {
		readonly workingMs: number;
		readonly elapsedMs?: number;
		readonly livedMs?: number;
	};
	readonly cause?: string;
	readonly causeTitle?: string;
	readonly causeModel?: string;
	readonly causeEffort?: string;
	readonly causeMixed?: true;
};

export type FaultsByRowAnswer = ModelAndEffort & {
	readonly countsAgainst: string;
	readonly faultsCaught: number;
	readonly mixedFindings: number;
	readonly foundBy: readonly {
		readonly name: string;
		readonly count: number;
	}[];
};

export type FinderRowAnswer = ModelAndEffort & {
	readonly foundBy: string;
	readonly faultsFound: number;
	readonly findingsRejected: number;
	readonly findingsForLater: number;
	readonly mixedFindings: number;
};

export type FaultsByItemRowAnswer = {
	readonly id: string;
	readonly title: string;
	readonly status: WorkItemStatus;
	readonly doneAt?: string;
	readonly faults: readonly {
		readonly name: string;
		readonly count: number;
	}[];
	readonly findingsRejected: number;
	readonly findingsBefore: number;
};

export type WeekAnswer = Spend & {
	readonly startsAt: string;
	readonly workingMs: number;
	readonly waitingMs: number;
	readonly defectsFound: number;
	readonly faultsCaught: number;
};

// The period has no start when it covers everything.
export type TotalsAnswer = {
	readonly from?: string;
	readonly to: string;
	readonly usage: readonly PricedUsageTotal[];
	readonly unassigned: readonly PricedUsageTotal[];
	readonly time: {
		readonly workingMs: number;
		readonly waitingMs: number;
		readonly unassignedWorkingMs: number;
		readonly defectWorkingMs: number;
	};
	readonly itemsDone: number;
	readonly defectsFound: number;
	readonly defectsWorkedOn: number;
	readonly overhead: {
		readonly calls: number;
		readonly estimatedShare?: number;
	};
	readonly faultsCaught: number;
	readonly rework: ReworkAnswer;
	readonly rows: readonly WorkItemRowAnswer[];
	readonly agents: readonly AgentRowAnswer[];
	readonly defects: readonly DefectRowAnswer[];
	readonly faultsBy: readonly FaultsByRowAnswer[];
	readonly finders: readonly FinderRowAnswer[];
	readonly faultsByItem: readonly FaultsByItemRowAnswer[];
	readonly weeks: readonly WeekAnswer[];
};
