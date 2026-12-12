import type { ActivityFeed, FeedEntry } from "./activity-feed.ts";
import type { EventLog } from "./event-log.ts";
import { HandoffStartReading } from "./handoff-start-reading.ts";
import { isBefore } from "./is-before.ts";
import type { ProjectReadings } from "./project-readings.ts";
import { QuestionReading } from "./question-reading.ts";
import type { Question } from "./questions.ts";
import { ReportSteps, type TimelineStep } from "./report-steps.ts";
import type { RunAsRead } from "./run-reading.ts";
import type { Sessions } from "./sessions.ts";
import {
	type ProjectSpending,
	type Spending,
	SpendingReading,
} from "./spending-reading.ts";
import { totalsByModelAndEffort } from "./usage-totals.ts";

export type { TimelineStep } from "./report-steps.ts";

// A model and effort a run made model requests with.
export type TimelineModel = {
	readonly model: string;
	readonly effort?: string;
	readonly requests: number;
};

// A run as the timeline shows it: when it began and ended and reported, the
// models it made requests with over the whole run, and what it reported in
// each step. It has only the keys it has a value for.
export type TimelineRun = {
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	readonly startedAt: Temporal.Instant;
	readonly finishedAt?: Temporal.Instant;
	readonly startedAgainAt?: Temporal.Instant;
	readonly lastReportAt?: Temporal.Instant;
	readonly models: readonly TimelineModel[];
	readonly steps: readonly TimelineStep[];
};

export type TimelineSession = {
	readonly session: number;
	readonly runs: readonly TimelineRun[];
	readonly happened: readonly FeedEntry[];
	readonly questions: readonly Question[];
	// Not a key of a session that has made no model request at all.
	readonly spending?: Spending;
	readonly handoffStartedAt?: Temporal.Instant;
};

export type TimelineAnswer = {
	readonly asOf: Temporal.Instant;
	readonly from: Temporal.Instant;
	readonly spending: ProjectSpending;
	readonly sessions: readonly TimelineSession[];
};

export type TimelineSetup = {
	readonly log: EventLog;
	readonly readings: ProjectReadings;
	readonly sessions: Sessions;
	readonly activityFeed: ActivityFeed;
};

// A sub-agent's start and end are in its run's bar, and a question's asking
// and answer in its band, not in what happened. A message is not shown in the
// timeline.
const LEFT_OUT_OF_HAPPENED: ReadonlySet<FeedEntry["what"]> = new Set([
	"sub-agent-started",
	"sub-agent-finished",
	"question-asked",
	"question-answered",
	"message-sent",
]);

// The last minutes of a project's live sessions: their runs, the steps in
// which each run reported, what each session did, the questions it put to
// the human and when its handoff started. Nothing is kept: the runs come from
// what the readings keep, and the reports, the spending, the questions, the
// handoffs and the feed's entries are read from the log on each answer, all
// but the feed's in one pass.
export class Timeline {
	readonly #log: EventLog;
	readonly #readings: ProjectReadings;
	readonly #sessions: Sessions;
	readonly #activityFeed: ActivityFeed;

	constructor({ log, readings, sessions, activityFeed }: TimelineSetup) {
		this.#log = log;
		this.#readings = readings;
		this.#sessions = sessions;
		this.#activityFeed = activityFeed;
	}

	// As of the given time, which is the clock's when left out. Which sessions
	// are live, and their runs, are as the record has them now: a caller that
	// reads several projects at one time gives the time it has just read.
	getOf(
		project: string,
		minutes: number,
		asOf: Temporal.Instant = this.#log.now(),
	): TimelineAnswer {
		const from = asOf.subtract({ minutes });
		const live = this.#sessions
			.getAll(project)
			.filter(({ state }) => state === "live");
		const { runs } = this.#readings.readWork(project);
		const { steps, questions, spending, handoffStarts } = this.#readLog(
			project,
			{ from, to: asOf },
		);
		const happened = this.#activityFeed
			.getSince(project, from)
			.filter(({ what }) => !LEFT_OUT_OF_HAPPENED.has(what));
		return {
			asOf,
			from,
			spending: spending.getProject(),
			sessions: live.map(({ number }) => ({
				session: number,
				runs: runs
					.filter((run) => run.session === number && isInWindow(run, from))
					.map((run) => timelineRunOf(run, steps)),
				happened: happened.filter(({ session }) => session === number),
				questions: questionsOf(questions, number, from),
				...spendingOf(spending, number),
				...handoffStartedAtOf(handoffStarts, number),
			})),
		};
	}

	#readLog(
		project: string,
		window: { from: Temporal.Instant; to: Temporal.Instant },
	) {
		const steps = new ReportSteps(window);
		const spending = new SpendingReading(window);
		const questions = new QuestionReading(this.#readings);
		const handoffStarts = new HandoffStartReading(this.#readings);
		for (const event of this.#log.getEvents(project)) {
			steps.take(event);
			spending.take(event);
			questions.apply(event);
			handoffStarts.apply(event);
		}
		questions.findDeadAt(window.to);
		return {
			steps,
			spending,
			questions: questions.getAll(),
			handoffStarts,
		};
	}
}

// The key `spending` only for a session that has made a model request.
function spendingOf(
	spending: SpendingReading,
	session: number,
): { spending?: Spending } {
	const figure = spending.findSession(session);
	return figure === undefined ? {} : { spending: figure };
}

// The key `handoffStartedAt` only for a session whose handoff stands.
function handoffStartedAtOf(
	handoffStarts: HandoffStartReading,
	session: number,
): { handoffStartedAt?: Temporal.Instant } {
	const handoffStartedAt = handoffStarts.findStartOf(session);
	return handoffStartedAt === undefined ? {} : { handoffStartedAt };
}

// The session's questions that wait, and those that ended at or after the
// window's start, oldest first.
function questionsOf(
	questions: readonly Question[],
	session: number,
	from: Temporal.Instant,
): readonly Question[] {
	return questions.filter(
		(question) => question.session === session && !endedBefore(question, from),
	);
}

// A question that waits has no end.
function endedBefore(
	{ answeredAt, closedAt }: Question,
	time: Temporal.Instant,
): boolean {
	const end = answeredAt ?? closedAt;
	return end !== undefined && isBefore(end, time);
}

// A run that has not finished, or finished at or after the window's start.
function isInWindow(run: RunAsRead, from: Temporal.Instant): boolean {
	return run.finishedAt === undefined || !isBefore(run.finishedAt, from);
}

function timelineRunOf(run: RunAsRead, steps: ReportSteps): TimelineRun {
	const { subAgentId, subAgentType, startedAt } = run;
	const { finishedAt, startedAgainAt, lastReportAt } = run;
	return {
		...(subAgentId === undefined ? {} : { subAgentId }),
		...(subAgentType === undefined ? {} : { subAgentType }),
		startedAt,
		...(finishedAt === undefined ? {} : { finishedAt }),
		...(startedAgainAt === undefined ? {} : { startedAgainAt }),
		...(lastReportAt === undefined ? {} : { lastReportAt }),
		models: modelsOf(run),
		steps: steps.of(run),
	};
}

// The totals `activity` answers, with the most requests first. The sort keeps
// the order of the totals among those with as many.
function modelsOf({ usage }: RunAsRead): TimelineModel[] {
	return totalsByModelAndEffort(usage)
		.map(({ model, effort, requests }) => ({
			model,
			...(effort === undefined ? {} : { effort }),
			requests,
		}))
		.sort((one, other) => other.requests - one.requests);
}
