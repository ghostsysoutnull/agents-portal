import type { TimelineRunAnswer } from "./timeline-answer.ts";
import { REPORTING_MS } from "./timeline-ground.ts";
import type { TimelineScale } from "./timeline-scale.ts";

// A run reports while it is not finished and its last report is recent.
export function isReporting(
	{ finishedAt, lastReportAt }: TimelineRunAnswer,
	scale: TimelineScale,
): boolean {
	return (
		finishedAt === undefined &&
		lastReportAt !== undefined &&
		scale.ageMs(lastReportAt) <= REPORTING_MS
	);
}
