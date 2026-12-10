import type { ActivityEntry } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { TimelineSessionAnswer } from "./timeline-answer.ts";
import {
	type EventMark,
	eventMarkOf,
	HANDOFF_STARTED,
} from "./timeline-event-marks.ts";
import { NEW_MS, type TimelineGround } from "./timeline-ground.ts";
import { firstCharacters } from "./timeline-pointer-text.ts";
import { QuestionMarks } from "./timeline-question-marks.ts";
import { percentText } from "./timeline-scale.ts";

// Marks closer than this share of the width would lie on each other.
const CLOSE_SHARE = 1.6;
const LEVELS = ["", " tl-up", " tl-down"] as const;
const CLOSING_NOTE_MS = 1_000;
const LEFT_EDGE = 0;

// What an entry may say of itself, which the kinds of entry share by name.
type Saying = {
	readonly item?: string;
	readonly items?: readonly string[];
	readonly text?: string;
	readonly message?: string;
	readonly itemTitle?: string;
};

// A mark of the row: when, how it looks, and what it says under the pointer.
type RowMark = {
	readonly at: string;
	readonly look: EventMark;
	readonly classes: string;
	readonly pointer: string;
};

// The row "what happened" of a session's lane: a mark for each entry, and one
// where its handoff started.
export class HappenedRow {
	readonly #ground: TimelineGround;
	readonly #questionMarks: QuestionMarks;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
		this.#questionMarks = new QuestionMarks(ground);
	}

	render(lane: TimelineSessionAnswer): Html {
		const entries = withoutClosingNotes(lane.happened);
		const marks = withHandoffMark(
			entries.map((entry) => this.#entryMark(entry)),
			this.#findHandoffMark(lane.handoffStartedAt),
		);
		return html`<div class="tl-row tl-events"><div class="tl-label muted">what happened</div><div class="tl-plot"><div class="tl-drift">${this.#ground.tickLines}${this.#questionMarks.render(lane.questions)}${this.#marks(marks)}</div></div><div class="tl-last"></div></div>`;
	}

	#entryMark(entry: ActivityEntry): RowMark {
		const look = eventMarkOf(entry.what);
		const pointer = this.#pointerText(entry, look.word);
		return { at: entry.at, look, classes: look.colour, pointer };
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

	// Only when the handoff started in the window.
	#findHandoffMark(startedAt: string | undefined): RowMark | undefined {
		if (
			startedAt === undefined ||
			this.#ground.scale.placeOf(startedAt) < LEFT_EDGE
		) {
			return undefined;
		}
		const look = HANDOFF_STARTED;
		const time = this.#ground.times.timeOfDay(startedAt);
		return {
			at: startedAt,
			look,
			classes: `${look.colour} tl-hoev`,
			pointer: `${time} · ${look.word}`,
		};
	}

	#marks(marks: readonly RowMark[]): Html[] {
		const places = marks.map(({ at }) => this.#ground.scale.placeOf(at));
		let level = 0;
		return marks.map((mark, index) => {
			const place = places[index] as number;
			const before = places[index - 1];
			level =
				before !== undefined && place - before < CLOSE_SHARE
					? (level + 1) % LEVELS.length
					: 0;
			return this.#mark(mark, place, LEVELS[level] as string);
		});
	}

	#mark(mark: RowMark, place: number, level: string): Html {
		const isNew = this.#ground.scale.ageMs(mark.at) <= NEW_MS;
		const classes = `tl-ev ${mark.classes}${level}${isNew ? " tl-new" : ""}`;
		return html`<span class="${classes}" style="left:${percentText(place)}" title="${mark.pointer}">${mark.look.sign}</span>`;
	}
}

// The handoff's mark among the others by its time, after those of its moment.
function withHandoffMark(
	marks: readonly RowMark[],
	handoffMark: RowMark | undefined,
): readonly RowMark[] {
	if (handoffMark === undefined) {
		return marks;
	}
	const startedAt = Temporal.Instant.from(handoffMark.at);
	const after = marks.findIndex(
		({ at }) => Temporal.Instant.compare(at, startedAt) > 0,
	);
	const index = after === -1 ? marks.length : after;
	return [...marks.slice(0, index), handoffMark, ...marks.slice(index)];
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
