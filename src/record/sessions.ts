import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";

export type Session = {
	readonly number: number;
	readonly agent: string;
	readonly claudeCodeSessionId?: string;
	readonly startedAt: Temporal.Instant;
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
}

function sessionsIn(events: readonly RecordedEvent[]): Session[] {
	return events.flatMap(toSessions);
}

// The number is the one the event was recorded under, so that a session and
// the events it did later always agree on it.
function toSessions(event: RecordedEvent): Session[] {
	if (event.kind !== "session-started" || event.actor.kind !== "session") {
		return [];
	}
	const number = event.actor.session;
	return [{ number, ...event.details, startedAt: event.at }];
}
