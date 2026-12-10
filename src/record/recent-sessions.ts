import { compareTimes } from "./is-before.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Session, Sessions } from "./sessions.ts";
import { totalsByModelAndEffort, type UsageTotal } from "./usage-totals.ts";
import type { WorkReading } from "./work-reading.ts";
import { type SessionTime, WorkTimes } from "./work-times.ts";

// A session with what all its runs spent, its time, and when the last of them
// reported, which is absent when none of them did.
export type RecentSession = {
	readonly session: Session;
	readonly usage: readonly UsageTotal[];
	readonly time: SessionTime;
	readonly lastReportAt?: Temporal.Instant;
};

// The sessions of a project with their cost and time, from its work read
// once for all of them.
export class RecentSessions {
	readonly #sessions: Sessions;
	readonly #readings: ProjectReadings;

	constructor(sessions: Sessions, readings: ProjectReadings) {
		this.#sessions = sessions;
		this.#readings = readings;
	}

	// The last ones, newest first by number.
	getOf(project: string, limit: number): readonly RecentSession[] {
		const sessions = this.#sessions.getAll(project).toReversed();
		return this.#withSpending(project, sessions.slice(0, limit));
	}

	// Every one, by number, the first first.
	getAll(project: string): readonly RecentSession[] {
		return this.#withSpending(project, this.#sessions.getAll(project));
	}

	#withSpending(
		project: string,
		sessions: readonly Session[],
	): readonly RecentSession[] {
		const work = this.#readings.readWork(project);
		const times = new WorkTimes(work);
		return sessions.map((session) => recentSessionOf(work, times, session));
	}
}

function recentSessionOf(
	work: WorkReading,
	times: WorkTimes,
	session: Session,
): RecentSession {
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
		time: times.getOfSession(session.number),
		...(lastReportAt === undefined ? {} : { lastReportAt }),
	};
}
