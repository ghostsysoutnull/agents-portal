import type { SilenceRule } from "./claim-reading.ts";
import type { EventLog } from "./event-log.ts";
import { compareTimes } from "./is-before.ts";
import type { Session, Sessions } from "./sessions.ts";
import { type SessionTime, sessionTimeOf } from "./times.ts";
import { totalsByModelAndEffort, type UsageTotal } from "./usage-totals.ts";
import { readWork, type WorkReading } from "./work-reading.ts";

// A session with what all its runs spent, its time, and when the last of them
// reported, which is absent when none of them did.
export type RecentSession = {
	readonly session: Session;
	readonly usage: readonly UsageTotal[];
	readonly time: SessionTime;
	readonly lastReportAt?: Temporal.Instant;
};

// The last sessions of a project with their cost and time, from its work read
// once for all of them.
export class RecentSessions {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #silence: SilenceRule;

	constructor(log: EventLog, sessions: Sessions, silence: SilenceRule) {
		this.#log = log;
		this.#sessions = sessions;
		this.#silence = silence;
	}

	// Newest first by number.
	getOf(project: string, limit: number): readonly RecentSession[] {
		const sessions = this.#sessions.getAll(project).toReversed();
		const work = readWork(this.#log, this.#silence, project);
		return sessions
			.slice(0, limit)
			.map((session) => recentSessionOf(work, session));
	}
}

function recentSessionOf(work: WorkReading, session: Session): RecentSession {
	const runs = work.runs.filter((run) => run.session === session.number);
	const lastReportAt = runs
		.flatMap((run) =>
			run.lastReportAt === undefined ? [] : [run.lastReportAt],
		)
		.toSorted(compareTimes)
		.at(-1);
	return {
		session,
		usage: totalsByModelAndEffort(runs.flatMap((run) => run.usage)),
		time: sessionTimeOf(work, session.number),
		...(lastReportAt === undefined ? {} : { lastReportAt }),
	};
}
