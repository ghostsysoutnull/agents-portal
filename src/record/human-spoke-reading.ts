import type { PromptFrom, RecordedEvent } from "./event.ts";
import { isBefore } from "./is-before.ts";

type PromptEvent = Extract<RecordedEvent, { kind: "prompt-reported" }>;
type AnsweredEvent = Extract<RecordedEvent, { kind: "question-answered" }>;

type LastPrompt = {
	readonly madeAt: Temporal.Instant;
	readonly from: PromptFrom;
};

// Works out from a project's events, read oldest first, when the human last
// spoke to each session: the latest of its start, of the prompts of the
// human's, by when they were made, and of the answers to its questions, by
// when they were recorded. Not known while the session's last prompt, by when
// it was made, is not known.
export class HumanSpokeReading {
	readonly #spokeAt = new Map<number, Temporal.Instant>();
	readonly #lastPrompts = new Map<number, LastPrompt>();
	readonly #askers = new Map<number, number>();

	// An answer is done by its session at the terminal, and by none on Telegram
	// and on the page.
	apply(event: RecordedEvent): void {
		if (event.kind === "question-answered") {
			this.#answer(event);
		} else if (event.actor.kind === "session") {
			this.#applyDoneBy(event.actor.session, event);
		}
	}

	// The time of each session whose time is known, by its number.
	getAll(): ReadonlyMap<number, Temporal.Instant> {
		return new Map(
			[...this.#spokeAt].filter(
				([session]) => this.#lastPrompts.get(session)?.from !== "unknown",
			),
		);
	}

	#applyDoneBy(session: number, event: RecordedEvent): void {
		if (event.kind === "session-started") {
			this.#spoke(session, event.at);
		} else if (event.kind === "prompt-reported") {
			this.#prompt(session, event);
		} else if (event.kind === "question-asked") {
			this.#askers.set(event.details.question, session);
		}
	}

	#answer(event: AnsweredEvent): void {
		const asker = this.#askers.get(event.details.question);
		if (asker !== undefined) {
			this.#spoke(asker, event.at);
		}
	}

	// Of two prompts made at one moment, the one recorded later is the last.
	#prompt(session: number, { details }: PromptEvent): void {
		const madeAt = Temporal.Instant.from(details.madeAt);
		const last = this.#lastPrompts.get(session);
		if (last === undefined || !isBefore(madeAt, last.madeAt)) {
			this.#lastPrompts.set(session, { madeAt, from: details.from });
		}
		if (details.from === "human") {
			this.#spoke(session, madeAt);
		}
	}

	#spoke(session: number, at: Temporal.Instant): void {
		const latest = this.#spokeAt.get(session);
		if (latest === undefined || isBefore(latest, at)) {
			this.#spokeAt.set(session, at);
		}
	}
}
