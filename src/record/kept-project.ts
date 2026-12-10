import { ClaimReading, type SilenceRule } from "./claim-reading.ts";
import { ContextReading, type SessionContext } from "./context-reading.ts";
import type { RecordedEvent } from "./event.ts";
import {
	FiguresAsJudged,
	type Judgement,
	type WithFigureAsJudged,
} from "./figures-as-judged.ts";
import { HumanSpokeReading } from "./human-spoke-reading.ts";
import { type Project, projectCreatedBy } from "./projects.ts";
import { ReportStretches } from "./report-stretches.ts";
import { RunReading } from "./run-reading.ts";
import { WorkItemReading } from "./work-item-reading.ts";
import type { WorkItem } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";

// What is kept of one project's events. Each event is taken in once, and what
// is worked out of the events is brought up to date by those that came after.
export class KeptProject {
	readonly #stretches = new ReportStretches();
	readonly #claims: ClaimReading;
	readonly #workItems = new WorkItemReading();
	readonly #humanSpoke = new HumanSpokeReading();
	readonly #contexts = new ContextReading();
	#events: readonly RecordedEvent[] = [];
	#project: Project | undefined;
	#runs: RunReading | undefined;
	#eventsInRuns = 0;
	readonly #figuresAsJudged: FiguresAsJudged;

	constructor(project: string, silence: SilenceRule) {
		this.#claims = new ClaimReading(silence);
		this.#figuresAsJudged = new FiguresAsJudged(project);
	}

	// Whether the events are those taken in, with more after them. The log only
	// adds at the end, so a list that is not is a guard.
	isFollowedBy(events: readonly RecordedEvent[]): boolean {
		const taken = this.#events.length;
		return (
			events.length >= taken &&
			(taken === 0 || events[taken - 1] === this.#events[taken - 1])
		);
	}

	takeIn(events: readonly RecordedEvent[]): void {
		if (events === this.#events) {
			return;
		}
		for (let at = this.#events.length; at < events.length; at++) {
			const event = events[at] as RecordedEvent;
			this.#claims.apply(event);
			this.#workItems.apply(event);
			this.#humanSpoke.apply(event);
			this.#contexts.apply(event);
			this.#figuresAsJudged.takeIn(event, at);
			this.#project ??= projectCreatedBy(event);
		}
		this.#events = events;
	}

	findProject(): Project | undefined {
		return this.#project;
	}

	getWorkItems(): readonly WorkItem[] {
		return this.#workItems.getAll();
	}

	findWorkItem(id: string): WorkItem | undefined {
		return this.#workItems.find(id);
	}

	getHumanSpokeTimes(): ReadonlyMap<number, Temporal.Instant> {
		return this.#humanSpoke.getAll();
	}

	getContexts(): ReadonlyMap<number, SessionContext> {
		return this.#contexts.getAll();
	}

	findShare(session: number): number | undefined {
		return this.#contexts.findShare(session);
	}

	withFiguresAsJudged<Judged extends Judgement>(
		judgements: readonly Judged[],
	): WithFigureAsJudged<Judged>[] {
		return this.#figuresAsJudged.withFigures(judgements);
	}

	// The claims as the events show them up to the time. What is kept is not
	// cut: the reading handed out is a copy.
	getClaimsAt(time: Temporal.Instant): ClaimReading {
		return this.#claims.copyCutAt(time);
	}

	// The runs are worked out anew only when the claims they were given have
	// changed: otherwise they take in the events they have not read.
	getWorkAt(time: Temporal.Instant): WorkReading {
		const claims = this.getClaimsAt(time);
		const given = [...claims.getEnded(), ...claims.getHeld()];
		if (this.#runs === undefined || !this.#runs.isGiven(given)) {
			this.#runs = new RunReading(given, this.#stretches);
			this.#eventsInRuns = 0;
		}
		for (let at = this.#eventsInRuns; at < this.#events.length; at++) {
			this.#runs.apply(this.#events[at] as RecordedEvent);
		}
		this.#eventsInRuns = this.#events.length;
		return {
			events: this.#events,
			runs: this.#runs.getRuns(),
			claims: claims.getAllUpTo(time),
		};
	}
}
