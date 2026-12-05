import type { Claim } from "../record/claims.ts";
import type { Session } from "../record/sessions.ts";
import type { WorkItem } from "../record/work-items.ts";
import type { PortalRecord } from "./portal-record.ts";

// A live session in an answer, with the whole work item it holds and since
// when, if it holds one.
export type LiveSessionAnswer = {
	readonly session: Session;
	readonly item?: WorkItem;
	readonly heldSince?: Temporal.Instant;
};

// The live sessions of a project, oldest first, as the Activity and the
// Project pages show them.
export function liveSessionsOf(
	record: PortalRecord,
	project: string,
): LiveSessionAnswer[] {
	const claims = record.claims.getHeld(project);
	return record.sessions
		.getAll(project)
		.filter(({ state }) => state === "live")
		.map((session) => ({
			session,
			...heldAnswer(
				record,
				claims.find((claim) => claim.session === session.number),
			),
		}));
}

function heldAnswer(
	record: PortalRecord,
	claim?: Claim,
): Omit<LiveSessionAnswer, "session"> {
	if (claim === undefined) {
		return {};
	}
	return { item: record.workItems.get(claim.item), heldSince: claim.beganAt };
}
