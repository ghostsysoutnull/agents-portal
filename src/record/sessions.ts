import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import { SessionEndedError } from "./session-ended-error.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";

export type Session = {
	readonly number: number;
	readonly agent: string;
	readonly claudeCodeSessionId?: string;
	readonly startedAt: Temporal.Instant;
	readonly state: "live" | "ended";
	// Present only when the session has ended: the time of its handoff.
	readonly endedAt?: Temporal.Instant;
};

export type NewSession = {
	readonly project: string;
	readonly agent: string;
	readonly claudeCodeSessionId?: string;
};

export class Sessions {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// Answers with the number because the caller has no other way to learn it.
	open(session: NewSession): number {
		const { project, ...described } = session;
		const number = this.getAll(project).length + 1;
		this.#log.add({
			project,
			actor: { kind: "session", session: number },
			kind: "session-started",
			details: described,
		});
		return number;
	}

	getAll(projectKey: string): readonly Session[] {
		this.#projects.get(projectKey);
		return sessionsIn(this.#log.getEvents(projectKey));
	}

	get(projectKey: string, number: number): Session {
		const session = this.getAll(projectKey).find(
			(candidate) => candidate.number === number,
		);
		if (!session) {
			throw new UnknownSessionError(projectKey, number);
		}
		return session;
	}

	getLive(projectKey: string, number: number): Session {
		const session = this.get(projectKey, number);
		if (session.state === "ended") {
			throw new SessionEndedError(projectKey, number);
		}
		return session;
	}
}

function sessionsIn(events: readonly RecordedEvent[]): Session[] {
	const endings = endingsIn(events);
	return events.flatMap((event) => toSessions(event, endings));
}

function endingsIn(
	events: readonly RecordedEvent[],
): Map<number, Temporal.Instant> {
	const endings = new Map<number, Temporal.Instant>();
	for (const event of events) {
		if (event.kind === "handoff-recorded" && event.actor.kind === "session") {
			endings.set(event.actor.session, event.at);
		}
	}
	return endings;
}

// The number is the one the event was recorded under, so that a session and
// the events it did later always agree on it.
function toSessions(
	event: RecordedEvent,
	endings: ReadonlyMap<number, Temporal.Instant>,
): Session[] {
	if (event.kind !== "session-started" || event.actor.kind !== "session") {
		return [];
	}
	const number = event.actor.session;
	const endedAt = endings.get(number);
	const session = { number, ...event.details, startedAt: event.at };
	return [
		endedAt === undefined
			? { ...session, state: "live" }
			: { ...session, state: "ended", endedAt },
	];
}
