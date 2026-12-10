import type {
	EventBody,
	ModelRequestDetails,
	NewEvent,
	PromptDetails,
	SubAgentFinishedDetails,
	ToolRunDetails,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { compareTimes } from "./is-before.ts";
import type { ProjectSession, Session, Sessions } from "./sessions.ts";
import type { SignOfLife, SignsOfLife } from "./signs-of-life.ts";

type Made = {
	readonly claudeCodeSessionId: string;
	readonly madeAt: Temporal.Instant;
};

type Said<Details> = Made & Omit<Details, "madeAt">;

// What Claude Code reported, as the portal takes it.
export type Report =
	| ({ readonly kind: "model-request" } & Said<ModelRequestDetails>)
	| ({ readonly kind: "tool-run" } & Said<ToolRunDetails>)
	| ({ readonly kind: "sub-agent-finished" } & Said<SubAgentFinishedDetails>)
	| ({ readonly kind: "prompt" } & Said<PromptDetails>);

type PlacedReport = {
	readonly project: string;
	readonly session: Session;
	readonly report: Report;
};

// The reports of a batch as the portal took them: those of a session, recorded
// or dropped, and the Claude Code sessions of the rest, which includes reports
// made after their session's handoff.
type SortedReports = {
	readonly recorded: PlacedReport[];
	readonly madeBeforeLead: PlacedReport[];
	readonly withoutSession: Set<string>;
};

// How many reports of a batch a session got, and how many it did not.
export type SessionReportCount = {
	readonly project: string;
	readonly session: number;
	readonly recorded: number;
	readonly dropped: number;
};

// What the portal did with a batch of reports.
export type TakenReports = {
	readonly sessions: readonly SessionReportCount[];
	// The Claude Code session ids of reports that no session took: they have no
	// session here, or the reports were made at or after its handoff.
	readonly claudeCodeSessionsWithoutSession: readonly string[];
};

// Records Claude Code's reports as done by the sessions they belong to.
export class Reports {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #signsOfLife: SignsOfLife;

	constructor(log: EventLog, sessions: Sessions, signsOfLife: SignsOfLife) {
		this.#log = log;
		this.#sessions = sessions;
		this.#signsOfLife = signsOfLife;
	}

	// A dead session comes back first, on its own, as it does on a call. The
	// reports are then added together: all of them, or none. Answers with what
	// became of them, since the log keeps only those recorded.
	take(reports: readonly Report[]): TakenReports {
		const sorted = this.#sort(reports);
		this.#bringBack(deadSessionsOf(sorted.recorded));
		this.#log.addAll(sorted.recorded.map(reportEvent));
		return {
			sessions: countBySession(sorted),
			claudeCodeSessionsWithoutSession: [...sorted.withoutSession],
		};
	}

	#sort(reports: readonly Report[]): SortedReports {
		const sorted: SortedReports = {
			recorded: [],
			madeBeforeLead: [],
			withoutSession: new Set(),
		};
		const findSession = this.#sessionFinder();
		for (const report of reports) {
			const found = findSession(report.claudeCodeSessionId);
			if (found === undefined || isMadeAfterHandoff(report, found.session)) {
				sorted.withoutSession.add(report.claudeCodeSessionId);
			} else if (isMadeBeforeLead(report, found.session)) {
				sorted.madeBeforeLead.push({ ...found, report });
			} else {
				sorted.recorded.push({ ...found, report });
			}
		}
		return sorted;
	}

	// A batch comes from one Claude Code session as a rule, and finding its
	// session reads the whole log, so each id is looked up once.
	#sessionFinder(): (
		claudeCodeSessionId: string,
	) => ProjectSession | undefined {
		const foundById = new Map<string, ProjectSession | undefined>();
		return (id) => {
			if (!foundById.has(id)) {
				foundById.set(id, this.#sessions.findLastOpenedBy(id));
			}
			return foundById.get(id);
		};
	}

	#bringBack(sessions: readonly SignOfLife[]): void {
		for (const session of sessions) {
			this.#signsOfLife.record(session);
		}
	}
}

// A report made at the handoff or after it is not the session's, whenever it
// arrives.
function isMadeAfterHandoff(report: Report, session: Session): boolean {
	return (
		session.endedAt !== undefined &&
		compareTimes(report.madeAt, session.endedAt) >= 0
	);
}

// A report made before the lead is not the session's.
function isMadeBeforeLead(report: Report, session: Session): boolean {
	return compareTimes(report.madeAt, session.startedAt) < 0;
}

type Tally = { readonly recorded: number; readonly dropped: number };

const ONE_RECORDED: Tally = { recorded: 1, dropped: 0 };
const ONE_DROPPED: Tally = { recorded: 0, dropped: 1 };

function countBySession({
	recorded,
	madeBeforeLead,
}: SortedReports): SessionReportCount[] {
	const counts = new Map<string, SessionReportCount>();
	for (const placed of recorded) {
		addTo(counts, placed, ONE_RECORDED);
	}
	for (const placed of madeBeforeLead) {
		addTo(counts, placed, ONE_DROPPED);
	}
	return [...counts.values()];
}

function addTo(
	counts: Map<string, SessionReportCount>,
	{ project, session }: PlacedReport,
	added: Tally,
): void {
	const key = `${project} ${session.number}`;
	const counted = counts.get(key) ?? {
		project,
		session: session.number,
		recorded: 0,
		dropped: 0,
	};
	counts.set(key, {
		...counted,
		recorded: counted.recorded + added.recorded,
		dropped: counted.dropped + added.dropped,
	});
}

function deadSessionsOf(placed: readonly PlacedReport[]): SignOfLife[] {
	const dead = new Map<string, SignOfLife>();
	for (const { project, session } of placed) {
		if (session.state === "dead") {
			dead.set(`${project} ${session.number}`, {
				project,
				session: session.number,
			});
		}
	}
	return [...dead.values()];
}

function reportEvent({ project, session, report }: PlacedReport): NewEvent {
	return {
		project,
		actor: { kind: "session", session: session.number },
		...eventBodyOf(report),
	};
}

function eventBodyOf(report: Report): EventBody {
	switch (report.kind) {
		case "model-request":
			return { kind: "model-request-reported", details: detailsOf(report) };
		case "tool-run":
			return { kind: "tool-run-reported", details: detailsOf(report) };
		case "sub-agent-finished":
			return { kind: "sub-agent-finished", details: detailsOf(report) };
		case "prompt":
			return { kind: "prompt-reported", details: detailsOf(report) };
	}
}

// Details are stored as JSON, so the time is kept as text.
function detailsOf<Taken extends Report>({
	kind: _kind,
	claudeCodeSessionId: _claudeCodeSessionId,
	madeAt,
	...said
}: Taken) {
	return { madeAt: madeAt.toString(), ...said };
}
