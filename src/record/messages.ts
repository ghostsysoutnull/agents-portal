import type { Claims } from "./claims.ts";
import type { NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { requireMessageFits } from "./message-fit.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Sessions } from "./sessions.ts";

// The work item is absent when its session held none.
export type Message = {
	readonly number: number;
	readonly session: number;
	readonly item?: string;
	readonly text: string;
	readonly toldAt: Temporal.Instant;
};

export type NewMessage = {
	readonly project: string;
	readonly session: number;
	readonly text: string;
};

export type MessageCollaborators = {
	readonly log: EventLog;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly readings: ProjectReadings;
};

// What a session tells the human, which needs no answer.
export class Messages {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #claims: Claims;
	readonly #readings: ProjectReadings;

	constructor(collaborators: MessageCollaborators) {
		this.#log = collaborators.log;
		this.#sessions = collaborators.sessions;
		this.#claims = collaborators.claims;
		this.#readings = collaborators.readings;
	}

	// Answers with the message, because the caller has no other way to learn
	// its number.
	tell(telling: NewMessage): Message {
		const { project, session, text } = telling;
		this.#sessions.requireNotEnded(project, session);
		requireMessageFits(text);
		const number = this.getAll(project).length + 1;
		this.#log.add(this.#sentEvent(telling, number));
		return this.#getLast(project);
	}

	// In the order of their numbers.
	getAll(projectKey: string): readonly Message[] {
		this.#readings.getProject(projectKey);
		return this.#log.getEvents(projectKey).flatMap(messagesOf);
	}

	#getLast(projectKey: string): Message {
		const last = this.getAll(projectKey).at(-1);
		if (last === undefined) {
			throw new Error(`The project ${projectKey} has no message.`);
		}
		return last;
	}

	#sentEvent({ project, session, text }: NewMessage, number: number): NewEvent {
		const item = this.#claims.findHeldBy(project, session);
		return {
			project,
			actor: { kind: "session", session },
			kind: "message-sent",
			details: {
				message: number,
				...(item === undefined ? {} : { item }),
				text,
			},
		};
	}
}

// Only a session tells, so an event of another actor holds no message.
function messagesOf(event: RecordedEvent): readonly Message[] {
	if (event.kind !== "message-sent" || event.actor.kind !== "session") {
		return [];
	}
	const { message, ...told } = event.details;
	return [
		{
			number: message,
			session: event.actor.session,
			...told,
			toldAt: event.at,
		},
	];
}
