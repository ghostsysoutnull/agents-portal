import type { Claim } from "./claims.ts";
import type {
	ModelRequestDetails,
	RecordedEvent,
	SubAgentFinishedDetails,
	ToolRunDetails,
} from "./event.ts";
import { compareTimes, isBefore } from "./is-before.ts";
import type { ReportStretches } from "./report-stretches.ts";
import type { Run, ToolRun, UsageEntry } from "./runs.ts";
import { type Stretch, Stretches } from "./stretches.ts";

// A run with the stretches its own model requests and tool runs were under way.
export type RunAsRead = Run & { readonly underWay: readonly Stretch[] };

// A claim with no end is held still.
export type ClaimHeld = Claim & { readonly endedAt?: Temporal.Instant };

type EndRead = Pick<Run, "finishedAt" | "startedAgainAt">;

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
	isHandedOff?: true;
	readonly usage: UsageEntry[];
	readonly underWay: Stretch[];
};

// Works the runs of a project's sessions out from its events, read oldest
// first, given every claim its sessions held. What it hands out is not changed
// by an event it takes in later.
export class RunReading {
	readonly #claims: readonly ClaimHeld[];
	readonly #stretches: ReportStretches;
	readonly #claimsBySession = new Map<number, ClaimHeld[]>();
	readonly #mainRuns = new Map<number, DraftRun>();
	readonly #subAgentRuns = new Map<string, DraftRun>();
	// Each run as handed out, kept until an event changes the run.
	readonly #views = new Map<DraftRun, RunAsRead>();
	#handedOut: readonly RunAsRead[] | undefined;

	constructor(claims: readonly ClaimHeld[], stretches: ReportStretches) {
		this.#claims = claims;
		this.#stretches = stretches;
		for (const claim of claims) {
			const ofSession = this.#claimsBySession.get(claim.session) ?? [];
			ofSession.push(claim);
			this.#claimsBySession.set(claim.session, ofSession);
		}
	}

	// Whether these are the claims it was given: the same count, and each with
	// the same session, work item, start and end.
	isGiven(claims: readonly ClaimHeld[]): boolean {
		return (
			claims.length === this.#claims.length &&
			claims.every((claim, at) => isSameClaim(claim, this.#claims[at]))
		);
	}

	apply(event: RecordedEvent): void {
		if (event.actor.kind !== "session") {
			return;
		}
		this.#handedOut = undefined;
		const { session } = event.actor;
		if (event.kind === "session-started") {
			this.#forget(this.#mainRuns.get(session));
			this.#mainRuns.set(session, {
				session,
				startedAt: event.at,
				usage: [],
				underWay: [],
			});
		} else if (event.kind === "handoff-recorded") {
			this.#finishMainRun(session, event.at);
		} else if (event.kind === "model-request-reported") {
			this.#takeModelRequest(session, event.sequence, event.details);
		} else if (event.kind === "tool-run-reported") {
			this.#takeToolRun(session, event.sequence, event.details);
		} else if (event.kind === "sub-agent-finished") {
			this.#takeSubAgentFinished(session, event.details);
		}
	}

	// Each session's main run, then its sub-agents' runs in the order they began.
	getRuns(): readonly RunAsRead[] {
		this.#handedOut ??= Object.freeze(
			[...this.#mainRuns.values()]
				.flatMap((main) => [main, ...this.#subAgentRunsOf(main.session)])
				.map((run) => this.#viewOf(run)),
		);
		return this.#handedOut;
	}

	#viewOf(run: DraftRun): RunAsRead {
		let view = this.#views.get(run);
		if (view === undefined) {
			const { finishedAt: _finishedAt, ...rest } = run;
			view = {
				...rest,
				...endRead(run),
				usage: Object.freeze([...run.usage]),
				underWay: Object.freeze([...run.underWay]),
				workingMs: new Stretches(run.underWay).lengthMs(),
			};
			this.#views.set(run, view);
		}
		return view;
	}

	#forget(run: DraftRun | undefined): void {
		if (run !== undefined) {
			this.#views.delete(run);
		}
	}

	#finishMainRun(session: number, at: Temporal.Instant): void {
		const main = this.#mainRuns.get(session);
		if (main !== undefined) {
			this.#forget(main);
			main.finishedAt = at;
		}
		for (const run of this.#subAgentRunsOf(session)) {
			this.#forget(run);
			run.isHandedOff = true;
		}
	}

	#takeModelRequest(
		session: number,
		sequence: number,
		details: ModelRequestDetails,
	): void {
		const underWay = this.#stretches.of(sequence, details);
		const run = this.#runOf(session, details, underWay.from);
		if (run !== undefined) {
			const item = this.#findItemHeld(session, underWay.to);
			run.usage.push(usageEntryOf(details, underWay.to, item));
			noteWork(run, underWay);
		}
	}

	#takeToolRun(
		session: number,
		sequence: number,
		details: ToolRunDetails,
	): void {
		const underWay = this.#stretches.of(sequence, details);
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
		if (run !== undefined && isLater(madeAt, run.finishedAt)) {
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
			const main = this.#mainRuns.get(session);
			this.#forget(main);
			return main;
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
		this.#forget(run);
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

function isSameClaim(claim: ClaimHeld, other: ClaimHeld | undefined): boolean {
	return (
		other !== undefined &&
		claim.session === other.session &&
		claim.item === other.item &&
		claim.beganAt.equals(other.beganAt) &&
		(claim.endedAt === undefined
			? other.endedAt === undefined
			: other.endedAt !== undefined && claim.endedAt.equals(other.endedAt))
	);
}

// From the moment the claim was recorded, up to the moment it ended.
function holdsAt(claim: ClaimHeld, time: Temporal.Instant): boolean {
	return (
		compareTimes(claim.beganAt, time) <= 0 &&
		(claim.endedAt === undefined || compareTimes(time, claim.endedAt) < 0)
	);
}

// A sub-agent handed off with no end after its last report finishes at that
// report. Otherwise, a sub-agent's latest end made before its last report leaves it at work
// again: no finish, and it started again with the earliest stretch reported
// after that end, or at the end when that stretch began before it. Read by
// when each report was made, not by when it arrived.
function endRead(run: DraftRun): EndRead {
	const { finishedAt, lastReportAt } = run;
	if (run.isHandedOff && lastReportAt !== undefined) {
		return {
			finishedAt:
				finishedAt !== undefined && !isBefore(finishedAt, lastReportAt)
					? finishedAt
					: lastReportAt,
		};
	}
	if (finishedAt === undefined) {
		return {};
	}
	if (
		run.subAgentId === undefined ||
		lastReportAt === undefined ||
		compareTimes(lastReportAt, finishedAt) <= 0
	) {
		return { finishedAt };
	}
	return { startedAgainAt: workStartedAfter(run.underWay, finishedAt) };
}

// The start of the earliest stretch reported after an end, up to a time when
// one is given. The end itself when that stretch began before it, and when no
// stretch was reported then.
export function workStartedAfter(
	underWay: readonly Stretch[],
	end: Temporal.Instant,
	until?: Temporal.Instant,
): Temporal.Instant {
	const [earliest] = underWay
		.filter(({ to }) => isBefore(end, to) && !isBefore(until ?? to, to))
		.map(({ from }) => from)
		.sort(compareTimes);
	return earliest !== undefined && isBefore(end, earliest) ? earliest : end;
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
