import type { SessionContext } from "../record/context-reading.ts";
import type { PortalRecord } from "./portal-record.ts";

// The keys of a session in an answer, each only when it is known.
type HumanSpokeAt = { readonly humanSpokeAt?: Temporal.Instant };
type ContextOfSession = { readonly context?: SessionContext };

// What activity and timeline answer of a live session beside its `session`:
// when the human last spoke to it, and how full its context is.
export type SessionFigures = HumanSpokeAt & ContextOfSession;

// The figures of each session of the project, by its number. Each is read once
// for the whole project.
export function sessionFiguresOf(
	record: PortalRecord,
	project: string,
): (session: number) => SessionFigures {
	const spokeTimes = record.humanSpokeTimes.getOf(project);
	const contexts = record.sessionContexts.getOf(project);
	return (session) => ({
		...humanSpokeAtOf(spokeTimes, session),
		...contextOf(contexts, session),
	});
}

function humanSpokeAtOf(
	times: ReadonlyMap<number, Temporal.Instant>,
	session: number,
): HumanSpokeAt {
	const humanSpokeAt = times.get(session);
	return humanSpokeAt === undefined ? {} : { humanSpokeAt };
}

function contextOf(
	contexts: ReadonlyMap<number, SessionContext>,
	session: number,
): ContextOfSession {
	const context = contexts.get(session);
	return context === undefined ? {} : { context };
}
