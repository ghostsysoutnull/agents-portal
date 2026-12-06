import type { Claim } from "./claims.ts";
import type {
	ModelRequestDetails,
	RecordedEvent,
	SubAgentFinishedDetails,
	ToolRunDetails,
} from "./event.ts";
import { compareTimes } from "./is-before.ts";
import type { Run, ToolRun, UsageEntry } from "./runs.ts";
import { type Stretch, Stretches } from "./stretches.ts";

// A run with the stretches its own model requests and tool runs were under way.
export type RunAsRead = Run & { readonly underWay: readonly Stretch[] };

// A claim with no end is held still.
type ClaimHeld = Claim & { readonly endedAt?: Temporal.Instant };

type SubAgentNamed = {
	readonly subAgentId?: string;
	readonly subAgentType?: string;
};

type DraftRun = {
	readonly session: number;
	readonly subAgentId?: string;
	subAgentType?: string;
	readonly startedAt: Temporal.Instant;
	lastReportAt?: Temporal.Instant;
	lastToolRun?: ToolRun;
	finishedAt?: Temporal.Instant;
	readonly usage: UsageEntry[];
	readonly underWay: Stretch[];
};

// Works the runs of a project's sessions out from its events, read oldest
// first, given every claim its sessions held.
export class RunReading {
	readonly #claimsBySession = new Map<number, ClaimHeld[]>();
	readonly #mainRuns = new Map<number, DraftRun>();
	readonly #subAgentRuns = new Map<string, DraftRun>();

	constructor(claims: readonly ClaimHeld[]) {
		for (const claim of claims) {
			const ofSession = this.#claimsBySession.get(claim.session) ?? [];
			ofSession.push(claim);
			this.#claimsBySession.set(claim.session, ofSession);
		}
	}

	apply(event: RecordedEvent): void {
		if (event.actor.kind !== "session") {
			return;
		}
		const { session } = event.actor;
		if (event.kind === "session-started") {
			this.#mainRuns.set(session, {
				session,
				startedAt: event.at,
				usage: [],
				underWay: [],
			});
		} else if (event.kind === "handoff-recorded") {
			this.#finishMainRun(session, event.at);
		} else if (event.kind === "model-request-reported") {
			this.#takeModelRequest(session, event.details);
		} else if (event.kind === "tool-run-reported") {
			this.#takeToolRun(session, event.details);
		} else if (event.kind === "sub-agent-finished") {
			this.#takeSubAgentFinished(session, event.details);
		}
	}

	// Each session's main run, then its sub-agents' runs in the order they began.
	getRuns(): readonly RunAsRead[] {
		return [...this.#mainRuns.values()]
			.flatMap((main) => [main, ...this.#subAgentRunsOf(main.session)])
			.map((run) => ({
				...run,
				workingMs: new Stretches(run.underWay).lengthMs(),
			}));
	}

	#finishMainRun(session: number, at: Temporal.Instant): void {
		const main = this.#mainRuns.get(session);
		if (main !== undefined) {
			main.finishedAt = at;
		}
	}

	#takeModelRequest(session: number, details: ModelRequestDetails): void {
		const underWay = underWayOf(details);
		const run = this.#runOf(session, details, underWay.from);
		if (run !== undefined) {
			const item = this.#findItemHeld(session, underWay.to);
			run.usage.push(usageEntryOf(details, underWay.to, item));
			noteWork(run, underWay);
		}
	}

	#takeToolRun(session: number, details: ToolRunDetails): void {
		const underWay = underWayOf(details);
		const run = this.#runOf(session, details, underWay.from);
		if (run !== undefined) {
			noteWork(run, underWay);
			noteToolRun(run, { tool: details.tool, madeAt: underWay.to });
		}
	}

	#takeSubAgentFinished(
		session: number,
		details: SubAgentFinishedDetails,
	): void {
		const madeAt = Temporal.Instant.from(details.madeAt);
		const run = this.#runOf(session, details, madeAt);
		if (run !== undefined) {
			run.finishedAt = madeAt;
		}
	}

	// The main run when the report names no sub-agent. A sub-agent's run begins
	// with its first report, and learns its type from the first that names it.
	// A session that never took the lead has no runs.
	#runOf(
		session: number,
		{ subAgentId, subAgentType }: SubAgentNamed,
		startedAt: Temporal.Instant,
	): DraftRun | undefined {
		if (subAgentId === undefined || !this.#mainRuns.has(session)) {
			return this.#mainRuns.get(session);
		}
		const key = subAgentKey({ session, subAgentId });
		const run = this.#subAgentRuns.get(key) ?? {
			session,
			subAgentId,
			startedAt,
			usage: [],
			underWay: [],
		};
		if (run.subAgentType === undefined && subAgentType !== undefined) {
			run.subAgentType = subAgentType;
		}
		this.#subAgentRuns.set(key, run);
		return run;
	}

	#findItemHeld(session: number, time: Temporal.Instant): string | undefined {
		return this.#claimsBySession
			.get(session)
			?.find((claim) => holdsAt(claim, time))?.item;
	}

	#subAgentRunsOf(session: number): DraftRun[] {
		return [...this.#subAgentRuns.values()]
			.filter((run) => run.session === session)
			.sort((one, other) => compareTimes(one.startedAt, other.startedAt));
	}
}

// What a report describes was under way for its duration, up to the moment
// the report was made.
function underWayOf(details: ModelRequestDetails | ToolRunDetails): Stretch {
	const madeAt = Temporal.Instant.from(details.madeAt);
	return {
		from: madeAt.subtract({ milliseconds: details.durationMs }),
		to: madeAt,
	};
}

// From the moment the claim was recorded, up to the moment it ended.
function holdsAt(claim: ClaimHeld, time: Temporal.Instant): boolean {
	return (
		compareTimes(claim.beganAt, time) <= 0 &&
		(claim.endedAt === undefined || compareTimes(time, claim.endedAt) < 0)
	);
}

function noteWork(run: DraftRun, underWay: Stretch): void {
	run.underWay.push(underWay);
	noteReport(run, underWay.to);
}

// Reports may arrive out of the order they were made in.
function noteReport(run: DraftRun, madeAt: Temporal.Instant): void {
	if (isLater(madeAt, run.lastReportAt)) {
		run.lastReportAt = madeAt;
	}
}

function noteToolRun(run: DraftRun, toolRun: ToolRun): void {
	if (isLater(toolRun.madeAt, run.lastToolRun?.madeAt)) {
		run.lastToolRun = toolRun;
	}
}

function isLater(time: Temporal.Instant, than?: Temporal.Instant): boolean {
	return than === undefined || compareTimes(than, time) < 0;
}

function usageEntryOf(
	details: ModelRequestDetails,
	madeAt: Temporal.Instant,
	item: string | undefined,
): UsageEntry {
	const { model, effort, inputTokens, outputTokens } = details;
	const { cacheReadTokens, cacheCreationTokens, costUsd } = details;
	return {
		madeAt,
		model,
		...(effort === undefined ? {} : { effort }),
		inputTokens,
		outputTokens,
		cacheReadTokens,
		cacheCreationTokens,
		costUsd,
		...(item === undefined ? {} : { item }),
	};
}

// A sub-agent's id is its own within its session.
export function subAgentKey({
	session,
	subAgentId,
}: {
	readonly session?: number;
	readonly subAgentId?: string;
}): string {
	return `${session} ${subAgentId}`;
}
