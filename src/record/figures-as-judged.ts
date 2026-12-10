import type { RecordedEvent } from "./event.ts";
import { FaultKindsReading } from "./fault-kinds-reading.ts";
import {
	type SuggestionFigure,
	SuggestionFigures,
} from "./suggestion-figures.ts";

// A judgement of a suggestion: the place of its suggestion-state-set in the
// project's log, the suggestion's kind, and the place where it took effect.
export type Judgement = {
	readonly position: number;
	readonly kind: number;
	readonly tookEffectAt: number;
};

export type WithFigureAsJudged<Judged extends Judgement> = Judged & {
	readonly figure: SuggestionFigure;
};

// The kinds of event a figure is worked out from: those FaultKindsReading
// reads the kinds and the findings from, those SuggestionFigures reads the
// work items from, and the suggestion-state-set where a suggestion took
// effect. A kind either of them comes to read must be added here. The guard is
// the test "right after a helped judgement, the figure as judged equals the
// figure now", in test/record/suggestions.test.ts.
const KINDS_A_FIGURE_IS_READ_FROM: ReadonlySet<RecordedEvent["kind"]> = new Set<
	RecordedEvent["kind"]
>([
	"item-created",
	"item-claimed",
	"item-finished",
	"retrospective-started",
	"kind-created",
	"finding-recorded",
	"finding-rejected",
	"finding-withdrawn",
	"findings-sorted",
	"suggestion-state-set",
]);

// The figures of a project's judgements, each worked out from the events
// before its judgement alone. The events before a judgement never change, so
// each figure is worked out once and kept, by the judgement's place in the
// project's log.
export class FiguresAsJudged {
	readonly #project: string;
	// Those of the kinds a figure is read from, in the log's order, beside
	// their places in the project's log.
	readonly #events: RecordedEvent[] = [];
	readonly #positions: number[] = [];
	readonly #kept = new Map<number, SuggestionFigure>();

	constructor(project: string) {
		this.#project = project;
	}

	// The events are taken in once each, in the log's order.
	takeIn(event: RecordedEvent, position: number): void {
		if (KINDS_A_FIGURE_IS_READ_FROM.has(event.kind)) {
			this.#events.push(event);
			this.#positions.push(position);
		}
	}

	withFigures<Judged extends Judgement>(
		judgements: readonly Judged[],
	): WithFigureAsJudged<Judged>[] {
		return judgements.map((judgement) => ({
			...judgement,
			figure: this.#getFigure(judgement),
		}));
	}

	#getFigure(judgement: Judgement): SuggestionFigure {
		const kept = this.#kept.get(judgement.position);
		if (kept !== undefined) {
			return kept;
		}
		const figure = this.#workOut(judgement);
		this.#kept.set(judgement.position, figure);
		return figure;
	}

	// SuggestionFigures compares places in the list it is given, so where the
	// suggestion took effect is given as its place in that list too.
	#workOut({ position, kind, tookEffectAt }: Judgement): SuggestionFigure {
		const before = this.#events.slice(0, this.#countBefore(position));
		const kinds = new FaultKindsReading(this.#project, before);
		return new SuggestionFigures(before, kinds).figureOf(
			kind,
			this.#countBefore(tookEffectAt),
		);
	}

	// How many of the events kept come before the place in the project's log.
	#countBefore(position: number): number {
		const firstNotBefore = this.#positions.findIndex(
			(kept) => kept >= position,
		);
		return firstNotBefore === -1 ? this.#positions.length : firstNotBefore;
	}
}
