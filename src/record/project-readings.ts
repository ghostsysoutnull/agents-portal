import type { ClaimReading } from "./claim-reading.ts";
import type { SessionContext } from "./context-reading.ts";
import type { DeathRule } from "./death-watch.ts";
import type { EventLog } from "./event-log.ts";
import type { Judgement, WithFigureAsJudged } from "./figures-as-judged.ts";
import { KeptProject } from "./kept-project.ts";
import type { Project } from "./projects.ts";
import { UnknownProjectError } from "./unknown-project-error.ts";
import type { WorkItem } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";

// What the portal works out of a project's events and keeps: the claims, the
// runs, the work items, the project, the figures as judged, when the human
// last spoke to each session and how full its context is. A read brings what
// is kept up to date from the log, then answers. Nothing is kept under a
// project's name before a read has found events of it.
export class ProjectReadings {
	readonly #log: EventLog;
	readonly #silence: DeathRule;
	readonly #kept = new Map<string, KeptProject>();

	constructor(log: EventLog, silence: DeathRule) {
		this.#log = log;
		this.#silence = silence;
	}

	// The one rule of silence of the portal: the sessions, the claims and the
	// feed ask here.
	foundDeadAt(lastSignOfLife: Temporal.Instant): Temporal.Instant {
		return this.#silence.foundDeadAt(lastSignOfLife);
	}

	isSilentTooLong(
		lastSignOfLife: Temporal.Instant,
		time: Temporal.Instant,
	): boolean {
		return this.#silence.isSilentTooLong(lastSignOfLife, time);
	}

	// The claims up to the time.
	readClaims(project: string, time: Temporal.Instant): ClaimReading {
		return this.#bringUp(project).getClaimsAt(time);
	}

	// The work up to the clock's time.
	readWork(project: string): WorkReading {
		return this.readWorkUpTo(project, this.#log.now());
	}

	readWorkUpTo(project: string, time: Temporal.Instant): WorkReading {
		return this.#bringUp(project).getWorkAt(time);
	}

	// In the order created, the archived included.
	getWorkItems(project: string): readonly WorkItem[] {
		return this.#bringUp(project).getWorkItems();
	}

	findWorkItem(project: string, id: string): WorkItem | undefined {
		return this.#bringUp(project).findWorkItem(id);
	}

	// The time of each session whose time is known, by its number.
	readHumanSpokeTimes(project: string): ReadonlyMap<number, Temporal.Instant> {
		return this.#bringUp(project).getHumanSpokeTimes();
	}

	// The context of each session that has tokens or a share, by its number.
	readContexts(project: string): ReadonlyMap<number, SessionContext> {
		return this.#bringUp(project).getContexts();
	}

	// The share recorded last for the session, if any.
	findShare(project: string, session: number): number | undefined {
		return this.#bringUp(project).findShare(session);
	}

	// Each judgement with its figure as judged. The places are in the project's
	// log, and each figure is worked out once and kept.
	readFiguresAsJudged<Judged extends Judgement>(
		project: string,
		judgements: readonly Judged[],
	): WithFigureAsJudged<Judged>[] {
		return this.#bringUp(project).withFiguresAsJudged(judgements);
	}

	findProject(key: string): Project | undefined {
		return this.#bringUp(key).findProject();
	}

	// Refuses a project that does not exist.
	getProject(key: string): Project {
		const project = this.findProject(key);
		if (project === undefined) {
			throw new UnknownProjectError(key);
		}
		return project;
	}

	#bringUp(project: string): KeptProject {
		const events = this.#log.getEvents(project);
		let kept = this.#kept.get(project);
		if (kept === undefined || !kept.isFollowedBy(events)) {
			kept = new KeptProject(project, this.#silence);
			if (events.length > 0) {
				this.#kept.set(project, kept);
			}
		}
		kept.takeIn(events);
		return kept;
	}
}
