import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	inSession,
	SECOND_SESSION_ID,
} from "../telemetry/batches.ts";
import { handoffSections, Portal, task } from "./portal.ts";

// The projects AP and XY, each with its session 1, led by the two fixture
// Claude Code sessions at 16:10 of the day the fixture batches were made, and
// AP's session 1 holding AP-1. The clock stands at 16:12.
export async function portalWithTwoProjects(): Promise<Portal> {
	const portal = new Portal();
	portal.atTimeAfterNoon({ hours: 28, minutes: 10 });
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/AP/items", task("A task of AP"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/XY/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: SECOND_SESSION_ID,
	});
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atTimeAfterNoon({ hours: 28, minutes: 12 });
	return portal;
}

// A model request of AP's session 1 made at the time given, and one of XY's.
export async function requestOfAP(
	portal: Portal,
	madeAt: string,
): Promise<void> {
	await portal.postLogs(batchOf(apiRequest(Temporal.Instant.from(madeAt))));
}

export async function requestOfXY(
	portal: Portal,
	madeAt: string,
): Promise<void> {
	const request = apiRequest(Temporal.Instant.from(madeAt));
	await portal.postLogs(batchOf(inSession(request, SECOND_SESSION_ID)));
}

// AP's session 1 hands off, and AP has no live session left.
export async function handOffSessionOfAP(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
}
