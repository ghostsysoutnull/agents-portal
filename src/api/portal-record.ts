import type { ActivityFeed } from "../record/activity-feed.ts";
import type { Briefings } from "../record/briefings.ts";
import type { Claims } from "../record/claims.ts";
import type { EventLog } from "../record/event-log.ts";
import type { Findings } from "../record/findings.ts";
import type { Handoffs } from "../record/handoffs.ts";
import type { Notes } from "../record/notes.ts";
import type { Projects } from "../record/projects.ts";
import type { Reports } from "../record/reports.ts";
import type { Runs } from "../record/runs.ts";
import type { Sessions } from "../record/sessions.ts";
import type { SignsOfLife } from "../record/signs-of-life.ts";
import type { Times } from "../record/times.ts";
import type { ToolCalls } from "../record/tool-calls.ts";
import type { Totals } from "../record/totals.ts";
import type { WorkItems } from "../record/work-items.ts";

// The parts of the record the API calls.
export type PortalRecord = {
	readonly log: EventLog;
	readonly projects: Projects;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly notes: Notes;
	readonly findings: Findings;
	readonly handoffs: Handoffs;
	readonly briefings: Briefings;
	readonly signsOfLife: SignsOfLife;
	readonly reports: Reports;
	readonly runs: Runs;
	readonly times: Times;
	readonly toolCalls: ToolCalls;
	readonly totals: Totals;
	readonly activityFeed: ActivityFeed;
};
