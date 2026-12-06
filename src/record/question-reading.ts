import {
	type DeathListener,
	type DeathRule,
	DeathWatch,
} from "./death-watch.ts";
import type { EventBody, RecordedEvent } from "./event.ts";
import type { Question, QuestionClosing } from "./questions.ts";

// The kinds a session adds by itself while it waits, as signs of life,
// measures, reports and git: they do not close its question. A kind of event
// added later closes a question unless it is added here.
const KINDS_THAT_DO_NOT_CLOSE: ReadonlySet<EventBody["kind"]> = new Set([
	"session-seen",
	"tool-call-measured",
	"model-request-reported",
	"tool-run-reported",
	"sub-agent-finished",
	"commit-recorded",
	"branch-moved",
	"push-recorded",
	"remote-recorded",
]);

type AskedEvent = Extract<RecordedEvent, { kind: "question-asked" }>;
type AnsweredEvent = Extract<RecordedEvent, { kind: "question-answered" }>;

// The questions of a project as its events show them up to a time, in the
// order of their numbers.
export function readQuestions(
	events: readonly RecordedEvent[],
	deathRule: DeathRule,
	time: Temporal.Instant,
): readonly Question[] {
	const reading = new QuestionReading(deathRule);
	for (const event of events) {
		reading.apply(event);
	}
	reading.findDeadAt(time);
	return reading.getAll();
}

// Works the questions out from the events, read oldest first. A session has
// one open question at most, and a question once closed stays closed.
class QuestionReading implements DeathListener {
	// The question numbered n is at n - 1.
	readonly #questions: Question[] = [];
	readonly #openBySession = new Map<number, number>();
	readonly #watch: DeathWatch;

	constructor(deathRule: DeathRule) {
		this.#watch = new DeathWatch(deathRule, this);
	}

	// The watch finds the deaths before the event, so a death at the very
	// time of an event comes first.
	apply(event: RecordedEvent): void {
		this.#watch.apply(event);
		if (event.kind === "question-asked") {
			this.#ask(event);
		} else if (event.kind === "question-answered") {
			this.#answer(event);
		} else if (event.kind === "telegram-switched" && !event.details.on) {
			this.#closeAll({ closedBecause: "switched-off", closedAt: event.at });
		} else if (event.kind === "handoff-recorded") {
			this.#closeOfActor(event, "handed-off");
		} else if (!KINDS_THAT_DO_NOT_CLOSE.has(event.kind)) {
			this.#closeOfActor(event, "went-on");
		}
	}

	findDeadAt(time: Temporal.Instant): void {
		this.#watch.findDeadAt(time);
	}

	foundDead(session: number, at: Temporal.Instant): void {
		this.#closeOf(session, { closedBecause: "found-dead", closedAt: at });
	}

	// A question closed when its session was found dead stays closed.
	cameBack(): void {}

	getAll(): readonly Question[] {
		return [...this.#questions];
	}

	#ask(event: AskedEvent): void {
		if (event.actor.kind !== "session") {
			return;
		}
		const { session } = event.actor;
		this.#closeOf(session, {
			closedBecause: "asked-again",
			closedAt: event.at,
		});
		const { question: number, ...asked } = event.details;
		this.#questions.push({
			number,
			session,
			...asked,
			askedAt: event.at,
			state: "open",
		});
		this.#openBySession.set(session, number);
	}

	#answer(event: AnsweredEvent): void {
		const { question: number, answer, where } = event.details;
		const question = this.#questions[number - 1];
		if (question?.state === "open") {
			this.#questions[number - 1] = {
				...question,
				state: "answered",
				answer,
				where,
				answeredAt: event.at,
			};
			this.#openBySession.delete(question.session);
		}
	}

	#closeAll(closing: QuestionClosing): void {
		for (const session of this.#openBySession.keys()) {
			this.#closeOf(session, closing);
		}
	}

	#closeOfActor(
		event: RecordedEvent,
		closedBecause: QuestionClosing["closedBecause"],
	): void {
		if (event.actor.kind === "session") {
			this.#closeOf(event.actor.session, { closedBecause, closedAt: event.at });
		}
	}

	#closeOf(session: number, closing: QuestionClosing): void {
		const question = this.#findOpenOf(session);
		if (question !== undefined) {
			this.#questions[question.number - 1] = {
				...question,
				state: "closed",
				...closing,
			};
			this.#openBySession.delete(session);
		}
	}

	#findOpenOf(session: number): Question | undefined {
		const number = this.#openBySession.get(session);
		return number === undefined ? undefined : this.#questions[number - 1];
	}
}
