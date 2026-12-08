import type { ActivityEntry } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { TimelineQuestionAnswer } from "./timeline-answer.ts";
import { eventMarkOf } from "./timeline-event-marks.ts";
import { NEW_MS, type TimelineGround } from "./timeline-ground.ts";
import { firstCharacters } from "./timeline-pointer-text.ts";
import { QuestionMarks } from "./timeline-question-marks.ts";
import { percentText } from "./timeline-scale.ts";

// Marks closer than this share of the width would lie on each other.
const CLOSE_SHARE = 1.6;
const LEVELS = ["", " tl-up", " tl-down"] as const;
const CLOSING_NOTE_MS = 1_000;

// What an entry may say of itself, which the kinds of entry share by name.
type Saying = {
	readonly item?: string;
	readonly items?: readonly string[];
	readonly text?: string;
	readonly message?: string;
	readonly itemTitle?: string;
};

// The row "what happened" of a session's lane: a mark for each entry.
export class HappenedRow {
	readonly #ground: TimelineGround;
	readonly #questionMarks: QuestionMarks;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
		this.#questionMarks = new QuestionMarks(ground);
	}

	render(
		happened: readonly ActivityEntry[],
		questions: readonly TimelineQuestionAnswer[],
	): Html {
		const entries = withoutClosingNotes(happened);
		return html`<div class="tl-row tl-events"><div class="tl-label muted">what happened</div><div class="tl-plot"><div class="tl-drift">${this.#ground.tickLines}${this.#questionMarks.render(questions)}${this.#marks(entries)}</div></div><div class="tl-last"></div></div>`;
	}

	#marks(entries: readonly ActivityEntry[]): Html[] {
		const places = entries.map(({ at }) => this.#ground.scale.placeOf(at));
		let level = 0;
		return entries.map((entry, index) => {
			const place = places[index] as number;
			const before = places[index - 1];
			level =
				before !== undefined && place - before < CLOSE_SHARE
					? (level + 1) % LEVELS.length
					: 0;
			return this.#mark(entry, place, LEVELS[level] as string);
		});
	}

	#mark(entry: ActivityEntry, place: number, level: string): Html {
		const { sign, word, colour } = eventMarkOf(entry.what);
		const isNew = this.#ground.scale.ageMs(entry.at) <= NEW_MS;
		const classes = `tl-ev ${colour}${level}${isNew ? " tl-new" : ""}`;
		const pointer = this.#pointerText(entry, word);
		return html`<span class="${classes}" style="left:${percentText(place)}" title="${pointer}">${sign}</span>`;
	}

	// Its time, its word, its work items and what it says, those it has.
	#pointerText(entry: ActivityEntry, word: string): string {
		const saying = entry as Saying;
		const said = [saying.text, saying.message, saying.itemTitle].find(
			(part) => part !== undefined && part !== "",
		);
		return [
			this.#ground.times.timeOfDay(entry.at),
			word,
			saying.item ?? saying.items?.join(", "),
			said === undefined ? undefined : firstCharacters(said),
		]
			.filter((part) => part !== undefined && part !== "")
			.join(" · ");
	}
}

// A finish is recorded with its closing note, whose ✎ would hide the ✓: a note
// of the same work item as a finish of the lane, at most a second from it, has
// no mark.
function withoutClosingNotes(
	entries: readonly ActivityEntry[],
): readonly ActivityEntry[] {
	const finishes = entries.filter(({ what }) => what === "item-finished");
	return entries.filter(
		(entry) => !finishes.some((finish) => isClosingNoteOf(entry, finish)),
	);
}

function isClosingNoteOf(entry: ActivityEntry, finish: ActivityEntry): boolean {
	return (
		entry.what === "note-added" &&
		(entry as Saying).item === (finish as Saying).item &&
		Math.abs(
			Temporal.Instant.from(entry.at).since(finish.at).total("milliseconds"),
		) <= CLOSING_NOTE_MS
	);
}
