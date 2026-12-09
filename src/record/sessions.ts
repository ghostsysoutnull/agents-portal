import type { DeathRule } from "./death-watch.ts";
import type { NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import { SessionEndedError } from "./session-ended-error.ts";
import { SignOfLifeShowing } from "./sign-of-life-showing.ts";
import { Silence } from "./silence.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";

export type Session = {
	readonly number: number;
	// The name of the newest session-named it did, absent when it did none.
	readonly name?: string;
	readonly agent: string;
	readonly claudeCodeSessionId?: string;
	// The top folder of the repository it works in, as it gave it at its lead.
	readonly folder?: string;
	readonly startedAt: Temporal.Instant;
	readonly lastSignOfLife: Temporal.Instant;
	readonly state: "live" | "dead" | "ended";
	// Present only when the session has ended: the time of its handoff.
	readonly endedAt?: Temporal.Instant;
};

export type ProjectSession = {
	readonly project: string;
	readonly session: Session;
};

export type Naming = {
	readonly name: string;
	readonly at: Temporal.Instant;
};

export type NewSession = {
	readonly project: string;
	readonly agent: string;
	readonly claudeCodeSessionId?: string;
	readonly folder?: string;
};

export class Sessions {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #silence: DeathRule;

	constructor(
		log: EventLog,
		projects: Projects,
		silence: DeathRule = new Silence(),
	) {
		this.#log = log;
		this.#projects = projects;
		this.#silence = silence;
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
		return sessionsIn(
			this.#log.getEvents(projectKey),
			this.#log.now(),
			this.#silence,
		);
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

	// The name of each session that has one, by its number.
	getNames(projectKey: string): ReadonlyMap<number, string> {
		this.#projects.get(projectKey);
		return namesIn(this.#log.getEvents(projectKey));
	}

	// Each name the session gave itself, oldest first.
	getNamings(projectKey: string, number: number): readonly Naming[] {
		this.get(projectKey, number);
		return this.#log
			.getEvents(projectKey)
			.flatMap((event) =>
				event.kind === "session-named" &&
				event.actor.kind === "session" &&
				event.actor.session === number
					? [{ name: event.details.name, at: event.at }]
					: [],
			);
	}

	// None when the name is the one the session has: equal is the same string.
	draftNaming(projectKey: string, number: number, name: string): NewEvent[] {
		if (this.get(projectKey, number).name === name) {
			return [];
		}
		return [
			{
				project: projectKey,
				actor: { kind: "session", session: number },
				kind: "session-named",
				details: { name },
			},
		];
	}

	// In whichever project it was opened.
	findLastOpenedBy(claudeCodeSessionId: string): ProjectSession | undefined {
		const started = this.#log
			.getAllEvents()
			.findLast(
				(event) =>
					event.kind === "session-started" &&
					event.details.claudeCodeSessionId === claudeCodeSessionId,
			);
		if (started === undefined || started.actor.kind !== "session") {
			return undefined;
		}
		const { project } = started;
		return { project, session: this.get(project, started.actor.session) };
	}

	// A session is found dead at this time if it shows no more signs of life.
	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant {
		return this.#silence.foundDeadAt(lastSignOfLife);
	}

	isSilentTooLong(
		lastSignOfLife: Temporal.Instant,
		time: Temporal.Instant,
	): boolean {
		return this.#silence.isSilentTooLong(lastSignOfLife, time);
	}

	// A dead session is let through: whatever it adds is a sign of life.
	requireNotEnded(projectKey: string, number: number): void {
		if (this.get(projectKey, number).state === "ended") {
			throw new SessionEndedError(projectKey, number);
		}
	}
}

function sessionsIn(
	events: readonly RecordedEvent[],
	now: Temporal.Instant,
	silence: DeathRule,
): Session[] {
	const endings = endingsIn(events);
	const names = namesIn(events);
	const signsOfLife = lastSignsOfLifeIn(events);
	return events.flatMap((event) =>
		toSessions(event, { endings, names, signsOfLife, now, silence }),
	);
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

// The newest name of each session, as events are read oldest first.
function namesIn(events: readonly RecordedEvent[]): Map<number, string> {
	const names = new Map<number, string>();
	for (const event of events) {
		if (event.kind === "session-named" && event.actor.kind === "session") {
			names.set(event.actor.session, event.details.name);
		}
	}
	return names;
}

function lastSignsOfLifeIn(
	events: readonly RecordedEvent[],
): Map<number, Temporal.Instant> {
	const signsOfLife = new Map<number, Temporal.Instant>();
	const showing = new SignOfLifeShowing();
	for (const event of events) {
		showing.apply(event);
		const session = showing.sessionShown();
		if (session !== undefined) {
			signsOfLife.set(session, event.at);
		}
	}
	return signsOfLife;
}

type Reading = {
	readonly endings: ReadonlyMap<number, Temporal.Instant>;
	readonly names: ReadonlyMap<number, string>;
	readonly signsOfLife: ReadonlyMap<number, Temporal.Instant>;
	readonly now: Temporal.Instant;
	readonly silence: DeathRule;
};

// The number is the one the event was recorded under, so that a session and
// the events it did later always agree on it.
function toSessions(event: RecordedEvent, reading: Reading): Session[] {
	if (event.kind !== "session-started" || event.actor.kind !== "session") {
		return [];
	}
	const number = event.actor.session;
	const endedAt = reading.endings.get(number);
	const name = reading.names.get(number);
	const lastSignOfLife = reading.signsOfLife.get(number) ?? event.at;
	const session = {
		number,
		...(name === undefined ? {} : { name }),
		...event.details,
		startedAt: event.at,
		lastSignOfLife,
	};
	if (endedAt !== undefined) {
		return [{ ...session, state: "ended", endedAt }];
	}
	const state = reading.silence.isSilentTooLong(lastSignOfLife, reading.now)
		? "dead"
		: "live";
	return [{ ...session, state }];
}
