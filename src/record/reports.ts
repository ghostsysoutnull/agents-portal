import type {
	EventBody,
	ModelRequestDetails,
	NewEvent,
	SubAgentFinishedDetails,
	ToolRunDetails,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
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
	| ({ readonly kind: "sub-agent-finished" } & Said<SubAgentFinishedDetails>);

type PlacedReport = {
	readonly project: string;
	readonly session: Session;
	readonly report: Report;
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
	// reports are then added together: all of them, or none.
	take(reports: readonly Report[]): void {
		const placed = this.#place(reports);
		this.#bringBack(deadSessionsOf(placed));
		this.#log.addAll(placed.map(reportEvent));
	}

	// A batch comes from one Claude Code session as a rule, and finding its
	// session reads the whole log, so each id is looked up once.
	#place(reports: readonly Report[]): PlacedReport[] {
		const foundById = new Map<string, ProjectSession | undefined>();
		return reports.flatMap((report) => {
			const id = report.claudeCodeSessionId;
			if (!foundById.has(id)) {
				foundById.set(id, this.#sessions.findLastOpenedBy(id));
			}
			const found = foundById.get(id);
			return found !== undefined && belongsTo(report, found.session)
				? [{ ...found, report }]
				: [];
		});
	}

	#bringBack(sessions: readonly SignOfLife[]): void {
		for (const session of sessions) {
			this.#signsOfLife.record(session);
		}
	}
}

// A report made before the lead, or arriving after the handoff, is not the
// session's.
function belongsTo(report: Report, session: Session): boolean {
	return (
		session.state !== "ended" &&
		Temporal.Instant.compare(report.madeAt, session.startedAt) >= 0
	);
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
