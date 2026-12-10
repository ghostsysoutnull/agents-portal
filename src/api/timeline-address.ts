import type { Hono } from "hono";
import { z } from "zod";
import type { Question } from "../record/questions.ts";
import { STEP_SECONDS } from "../record/report-steps.ts";
import type { Session } from "../record/sessions.ts";
import { SPENDING_SECONDS } from "../record/spending-reading.ts";
import type { TimelineSession } from "../record/timeline.ts";
import { answer } from "./came-back.ts";
import { type HumanSpokeAt, humanSpokeAtOf } from "./human-spoke-at.ts";
import { readQuery } from "./input.ts";
import { type LiveSessionAnswer, liveSessionsOf } from "./live-sessions.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

const DEFAULT_MINUTES = 2;

// Exactly one of these texts, as `days` of the totals is.
const TimelineQuery = z.object({
	minutes: z.enum(["2", "5", "10", "30"]).transform(Number).optional(),
});

type LaneAnswer = HumanSpokeAt & {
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

// The last minutes of a project's live sessions, step by step, as the
// Activity page shows them. Reading it adds no event.
export class TimelineAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects/:project/timeline", (context) => this.#get(context));
	}

	#get(context: ProjectContext): Response {
		const { minutes = DEFAULT_MINUTES } = readQuery(context, TimelineQuery);
		const project = context.req.param("project");
		const { asOf, from, spending, sessions } = this.#record.timeline.getOf(
			project,
			minutes,
		);
		const lanes = new Map(sessions.map((lane) => [lane.session, lane]));
		const spokeTimes = this.#record.humanSpokeTimes.getOf(project);
		return answer(context, {
			asOf,
			minutes,
			from,
			stepSeconds: STEP_SECONDS,
			spending: { seconds: SPENDING_SECONDS, ...spending },
			sessions: liveSessionsOf(this.#record, project).flatMap((live) =>
				laneAnswer(
					{ ...live, ...humanSpokeAtOf(spokeTimes, live.session.number) },
					lanes.get(live.session.number),
				),
			),
		});
	}
}

// Nothing for a session that the record's own read does not have live.
function laneAnswer(
	live: LiveSessionAnswer & HumanSpokeAt,
	lane?: TimelineSession,
): LaneAnswer[] {
	if (lane === undefined) {
		return [];
	}
	const { item, heldSince, ...sessionAndHumanSpokeAt } = live;
	const { spending, handoffStartedAt } = lane;
	return [
		{
			...sessionAndHumanSpokeAt,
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
