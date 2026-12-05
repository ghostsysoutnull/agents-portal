import type { Claim } from "./claims.ts";
import type {
	ModelRequestDetails,
	RecordedEvent,
	SubAgentFinishedDetails,
	ToolRunDetails,
} from "./event.ts";
import type { Run, ToolRun, UsageEntry } from "./runs.ts";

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
};

// Works the runs of a project's sessions out from its events, read oldest
// first, given every claim its sessions held.
export class RunReading {
	readonly #claims: readonly ClaimHeld[];
	readonly #mainRuns = new Map<number, DraftRun>();
	readonly #subAgentRuns = new Map<string, DraftRun>();

	constructor(claims: readonly ClaimHeld[]) {
		this.#claims = claims;
	}

	apply(event: RecordedEvent): void {
		if (event.actor.kind !== "session") {
			return;
		}
		const { session } = event.actor;
		if (event.kind === "session-started") {
			this.#mainRuns.set(session, { session, startedAt: event.at, usage: [] });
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
	getRuns(): readonly Run[] {
		return [...this.#mainRuns.values()].flatMap((main) => [
			main,
			...this.#subAgentRunsOf(main.session),
		]);
	}

	#finishMainRun(session: number, at: Temporal.Instant): void {
		const main = this.#mainRuns.get(session);
		if (main !== undefined) {
			main.finishedAt = at;
		}
	}

	#takeModelRequest(session: number, details: ModelRequestDetails): void {
		const madeAt = Temporal.Instant.from(details.madeAt);
		const run = this.#runOf(session, details, startOf(madeAt, details));
		if (run !== undefined) {
			const item = this.#findItemHeld(session, madeAt);
			run.usage.push(usageEntryOf(details, madeAt, item));
			noteReport(run, madeAt);
		}
	}

	#takeToolRun(session: number, details: ToolRunDetails): void {
		const madeAt = Temporal.Instant.from(details.madeAt);
		const run = this.#runOf(session, details, startOf(madeAt, details));
		if (run !== undefined) {
			noteReport(run, madeAt);
			noteToolRun(run, { tool: details.tool, madeAt });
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
		const key = `${session} ${subAgentId}`;
		const run = this.#subAgentRuns.get(key) ?? {
			session,
			subAgentId,
			startedAt,
			usage: [],
		};
		if (run.subAgentType === undefined && subAgentType !== undefined) {
			run.subAgentType = subAgentType;
		}
		this.#subAgentRuns.set(key, run);
		return run;
	}

	#findItemHeld(session: number, time: Temporal.Instant): string | undefined {
		return this.#claims.find(
			(claim) => claim.session === session && holdsAt(claim, time),
		)?.item;
	}

	#subAgentRunsOf(session: number): DraftRun[] {
		return [...this.#subAgentRuns.values()]
			.filter((run) => run.session === session)
			.sort((one, other) =>
				Temporal.Instant.compare(one.startedAt, other.startedAt),
			);
	}
}

// What a report describes started its duration before the report was made.
function startOf(
	madeAt: Temporal.Instant,
	{ durationMs }: { readonly durationMs: number },
): Temporal.Instant {
	return madeAt.subtract({ milliseconds: durationMs });
}

// From the moment the claim was recorded, up to the moment it ended.
function holdsAt(claim: ClaimHeld, time: Temporal.Instant): boolean {
	return (
		Temporal.Instant.compare(claim.beganAt, time) <= 0 &&
		(claim.endedAt === undefined ||
			Temporal.Instant.compare(time, claim.endedAt) < 0)
	);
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
	return than === undefined || Temporal.Instant.compare(than, time) < 0;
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
