import type { Context, Hono } from "hono";
import type { Project } from "../record/projects.ts";
import { STEP_SECONDS } from "../record/report-steps.ts";
import { SPENDING_SECONDS } from "../record/spending-reading.ts";
import { isSpendingKnown } from "../spending-known.ts";
import { questionsWorkAndFeedOf } from "./all-projects-reads.ts";
import { allProjectsSpendingOf } from "./all-projects-spending.ts";
import { answer } from "./came-back.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import {
	type ProjectTimelineAnswer,
	projectTimelineOf,
	readTimelineMinutes,
	TimelineQuery,
} from "./project-timeline.ts";

// The colours of the projects, in a fixed order: the seventh project has the
// first again.
const PROJECT_COLOURS = 6;

// The last minutes of the live sessions of every project, all read at one
// time, how fast all projects and each project spend now, the questions that
// wait, the work items held and the newest of the feeds of every project.
// Reading it adds no event.
export class AllProjectsActivityAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/activity", takes({ query: TimelineQuery }), (context) =>
			this.#get(context),
		);
	}

	// The questions, the work and the feeds are read at the clock's time, as
	// the timelines are.
	#get(context: Context<PortalEnv>): Response {
		const minutes = readTimelineMinutes(context);
		const asOf = this.#record.log.now();
		const projects = this.#projectsRead(minutes, asOf);
		const spending = allProjectsSpendingOf(
			projects.map(({ timeline }) => timeline.spending),
		);
		const keys = projects.map(({ project }) => project.key);
		return answer(context, {
			asOf,
			minutes,
			from: asOf.subtract({ minutes }),
			stepSeconds: STEP_SECONDS,
			spending: { seconds: SPENDING_SECONDS, ...spending },
			projects: projects.map(projectAnswer),
			...questionsWorkAndFeedOf(this.#record, keys),
		});
	}

	#projectsRead(
		minutes: number,
		asOf: Temporal.Instant,
	): readonly ProjectRead[] {
		return this.#record.projects.getAll().map((project) => ({
			project,
			timeline: projectTimelineOf(this.#record, {
				project: project.key,
				minutes,
				asOf,
			}),
		}));
	}
}

// A project with its timeline, read at the time of the answer.
type ProjectRead = {
	readonly project: Project;
	readonly timeline: ProjectTimelineAnswer;
};

// The place is the project's in the order the projects were created.
function projectAnswer({ project, timeline }: ProjectRead, place: number) {
	const { spending, sessions } = timeline;
	const known = isSpendingKnown(timeline);
	return {
		key: project.key,
		name: project.name,
		colour: (place % PROJECT_COLOURS) + 1,
		...(known ? { spending: spending.now } : {}),
		sessions,
	};
}
