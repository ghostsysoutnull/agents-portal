import { sum } from "../sum.ts";
import type { EndedClaim } from "./claim-reading.ts";
import { groupBy } from "./group-by.ts";
import { Stretches } from "./stretches.ts";
import type { RunWork, WorkAndClaims } from "./work-reading.ts";
import { stretchesOf } from "./work-reading.ts";

// The time inside claims: working, and the rest of it waiting.
export type ClaimedTime = {
	readonly workingMs: number;
	readonly waitingMs: number;
};

// Unassigned working time is the session's working time outside its claims.
export type SessionTime = ClaimedTime & {
	readonly unassignedWorkingMs: number;
};

// Works working time and waiting out from the runs and claims of one answer.
// What takes long to work out, a session's time at work and the claims of a
// session on a work item, is worked out once and then reused.
export class WorkTimes {
	readonly #runsBySession: ReadonlyMap<number, readonly RunWork[]>;
	readonly #claimsBySession: ReadonlyMap<number, readonly EndedClaim[]>;
	readonly #claims: readonly EndedClaim[];
	readonly #working = new Map<number, Stretches>();
	readonly #held = new Map<string, Stretches>();

	constructor({ runs, claims }: WorkAndClaims) {
		this.#runsBySession = groupBy(runs, ({ session }) => session);
		this.#claimsBySession = groupBy(claims, ({ session }) => session);
		this.#claims = claims;
	}

	hasRuns(session: number): boolean {
		return this.#runsBySession.has(session);
	}

	// The time of every session that has a run, added up.
	getOfAllSessions(): SessionTime {
		const times = [...this.#runsBySession.keys()].map((session) =>
			this.getOfSession(session),
		);
		return {
			workingMs: sum(times.map((time) => time.workingMs)),
			waitingMs: sum(times.map((time) => time.waitingMs)),
			unassignedWorkingMs: sum(times.map((time) => time.unassignedWorkingMs)),
		};
	}

	getOfSession(session: number): SessionTime {
		const working = this.#workingOf(session);
		const inClaims = timeInside(
			stretchesOf(this.#claimsBySession.get(session) ?? []),
			working,
		);
		const workingMs = working.lengthMs();
		return {
			workingMs,
			waitingMs: inClaims.waitingMs,
			unassignedWorkingMs: workingMs - inClaims.workingMs,
		};
	}

	// The time of the sessions that held the work item, inside their claims.
	getOnWorkItem(item: string): ClaimedTime {
		const holders = new Set(
			this.#claims
				.filter((claim) => claim.item === item)
				.map(({ session }) => session),
		);
		return [...holders]
			.map((session) =>
				timeInside(this.#heldBy(session, item), this.#workingOf(session)),
			)
			.reduce(addedUp, { workingMs: 0, waitingMs: 0 });
	}

	// The time any of a session's runs was working, from its lead on. The main
	// run comes first and began with the lead.
	#workingOf(session: number): Stretches {
		let working = this.#working.get(session);
		if (working === undefined) {
			const runs = this.#runsBySession.get(session) ?? [];
			const all = new Stretches(runs.flatMap((run) => run.underWay));
			const [main] = runs;
			working = main === undefined ? all : all.startingAt(main.startedAt);
			this.#working.set(session, working);
		}
		return working;
	}

	#heldBy(session: number, item: string): Stretches {
		const key = `${session} ${item}`;
		let held = this.#held.get(key);
		if (held === undefined) {
			const claims = this.#claimsBySession.get(session) ?? [];
			held = stretchesOf(claims.filter((claim) => claim.item === item));
			this.#held.set(key, held);
		}
		return held;
	}
}

function timeInside(claimed: Stretches, working: Stretches): ClaimedTime {
	const workingMs = working.cutTo(claimed).lengthMs();
	return { workingMs, waitingMs: claimed.lengthMs() - workingMs };
}

function addedUp(one: ClaimedTime, other: ClaimedTime): ClaimedTime {
	return {
		workingMs: one.workingMs + other.workingMs,
		waitingMs: one.waitingMs + other.waitingMs,
	};
}
