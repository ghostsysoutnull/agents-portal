import type { SessionContext } from "./context-reading.ts";
import type { NewEvent } from "./event.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { ProjectSession, Sessions } from "./sessions.ts";

// A share of the context used, as the status line script of the machine sends
// it: of 0 or more, and over 100 too.
export type ReportedShare = {
	readonly claudeCodeSessionId: string;
	readonly usedPercentage: number;
};

// How full the context of each session is: the tokens read from its model
// requests, and the shares its status line sends.
export class SessionContexts {
	readonly #sessions: Sessions;
	readonly #readings: ProjectReadings;

	constructor(sessions: Sessions, readings: ProjectReadings) {
		this.#sessions = sessions;
		this.#readings = readings;
	}

	// The context of each session that has tokens or a share, by its number,
	// ended and dead sessions included. Refuses a project that does not exist.
	getOf(project: string): ReadonlyMap<number, SessionContext> {
		this.#readings.getProject(project);
		return this.#readings.readContexts(project);
	}

	// The event that records the share, rounded to a whole number with a half
	// up, for the live session opened last with the id, when it differs from
	// that session's last one. None otherwise.
	draftShare({
		claudeCodeSessionId,
		usedPercentage,
	}: ReportedShare): NewEvent[] {
		const found = this.#findLive(claudeCodeSessionId);
		const share = Math.round(usedPercentage);
		if (found === undefined || this.#isLastShare(found, share)) {
			return [];
		}
		return [
			{
				project: found.project,
				actor: { kind: "session", session: found.session.number },
				kind: "context-reported",
				details: { share },
			},
		];
	}

	// The session opened last with the id is the one, even when an older one
	// with the same id is live.
	#findLive(claudeCodeSessionId: string): ProjectSession | undefined {
		const found = this.#sessions.findLastOpenedBy(claudeCodeSessionId);
		return found?.session.state === "live" ? found : undefined;
	}

	#isLastShare({ project, session }: ProjectSession, share: number): boolean {
		return this.#readings.findShare(project, session.number) === share;
	}
}
