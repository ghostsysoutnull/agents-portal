import type { Context } from "hono";
import { z } from "zod";
import type { Question } from "../record/questions.ts";
import type { Session } from "../record/sessions.ts";
import type { ProjectSpending } from "../record/spending-reading.ts";
import type { TimelineSession } from "../record/timeline.ts";
import { readQuery } from "./input.ts";
import { type LiveSessionAnswer, liveSessionsOf } from "./live-sessions.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { type SessionFigures, sessionFiguresOf } from "./session-figures.ts";

const DEFAULT_MINUTES = 2;

// Exactly one of these texts, as `days` of the totals is.
export const TimelineQuery = z.object({
	minutes: z.enum(["2", "5", "10", "30"]).transform(Number).optional(),
});

// The window a timeline is asked for, from the address's `minutes`.
export function readTimelineMinutes(context: Context<PortalEnv>): number {
	const { minutes = DEFAULT_MINUTES } = readQuery(context, TimelineQuery);
	return minutes;
}

export type LaneAnswer = SessionFigures & {
	readonly session: Session;
	readonly item?: {
		readonly id: string;
		readonly kind: string;
		readonly title: string;
	};
	readonly heldSince?: Temporal.Instant;
	readonly runs: TimelineSession["runs"];
	readonly happened: TimelineSession["happened"];
	readonly questions: readonly QuestionOnTimeline[];
	readonly spending?: TimelineSession["spending"];
	readonly handoffStartedAt?: Temporal.Instant;
};

// A question as the `questions` address gives it, with neither its session,
// which the lane has, nor its options, which the panel does not show.
type QuestionOnTimeline = Omit<Question, "session" | "options">;

// A project's timeline as the addresses answer it: a lane for each live
// session.
export type ProjectTimelineAnswer = {
	readonly asOf: Temporal.Instant;
	readonly from: Temporal.Instant;
	readonly spending: ProjectSpending;
	readonly sessions: readonly LaneAnswer[];
};

// The project's timeline of the minutes given, as of the time given, or of the
// clock's time when none is given.
export type TimelineAsked = {
	readonly project: string;
	readonly minutes: number;
	readonly asOf?: Temporal.Instant;
};

export function projectTimelineOf(
	record: PortalRecord,
	{ project, minutes, asOf }: TimelineAsked,
): ProjectTimelineAnswer {
	const timeline = record.timeline.getOf(project, minutes, asOf);
	const lanes = new Map(timeline.sessions.map((lane) => [lane.session, lane]));
	const figuresOf = sessionFiguresOf(record, project);
	return {
		...timeline,
		sessions: liveSessionsOf(record, project).flatMap((live) =>
			laneAnswer(
				{ ...live, ...figuresOf(live.session.number) },
				lanes.get(live.session.number),
			),
		),
	};
}

// Nothing for a session that the record's own read does not have live.
function laneAnswer(
	live: LiveSessionAnswer & SessionFigures,
	lane?: TimelineSession,
): LaneAnswer[] {
	if (lane === undefined) {
		return [];
	}
	const { item, heldSince, ...sessionAndFigures } = live;
	const { spending, handoffStartedAt } = lane;
	return [
		{
			...sessionAndFigures,
			...(item === undefined
				? {}
				: {
						item: { id: item.id, kind: item.kind, title: item.title },
						heldSince,
					}),
			runs: lane.runs,
			happened: lane.happened,
			questions: lane.questions.map(onTimeline),
			...(spending === undefined ? {} : { spending }),
			...(handoffStartedAt === undefined ? {} : { handoffStartedAt }),
		},
	];
}

function onTimeline({
	session,
	options,
	...question
}: Question): QuestionOnTimeline {
	return question;
}
