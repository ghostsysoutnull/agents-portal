import {
	type EndedClaim,
	readClaims,
	type SilenceRule,
} from "./claim-reading.ts";
import type { RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { type RunAsRead, RunReading } from "./run-reading.ts";
import { Stretches } from "./stretches.ts";

// What a project's log shows of the work in it, read once, up to now.
export type WorkReading = {
	readonly events: readonly RecordedEvent[];
	readonly runs: readonly RunAsRead[];
	// Every claim; one still held is counted up to now.
	readonly claims: readonly EndedClaim[];
};

// A report may arrive after the claim it was made in has ended, so the claims
// are read to the end before any usage is given its work item.
export function readWork(
	log: EventLog,
	silence: SilenceRule,
	project: string,
): WorkReading {
	const events = log.getEvents(project);
	const now = log.now();
	const claims = readClaims(events, silence, now);
	const runReading = new RunReading([
		...claims.getEnded(),
		...claims.getHeld(),
	]);
	for (const event of events) {
		runReading.apply(event);
	}
	return { events, runs: runReading.getRuns(), claims: claims.getAllUpTo(now) };
}

// The time a session held a work item.
export function heldStretches(
	claims: readonly EndedClaim[],
	session: number,
	item: string,
): Stretches {
	return stretchesOf(
		claims.filter((claim) => claim.session === session && claim.item === item),
	);
}

export function stretchesOf(claims: readonly EndedClaim[]): Stretches {
	return new Stretches(
		claims.map(({ beganAt, endedAt }) => ({ from: beganAt, to: endedAt })),
	);
}
