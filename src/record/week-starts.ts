import { isBefore } from "./is-before.ts";
import { itemAt } from "./item-at.ts";
import { earlierOf, laterOf, type Stretch } from "./stretches.ts";

// The part of a stretch that lies in one week, by the week's place in the list.
export type WeekPiece = {
	readonly week: number;
	readonly stretch: Stretch;
};

// The weeks from the one that holds a first moment to the one that holds a
// last. A week starts at the first moment of a Monday in a time zone. The last
// week has no end: whatever is dated after the last moment is in it.
export class WeekStarts {
	// Oldest first.
	readonly #starts: readonly Temporal.Instant[];

	constructor(
		first: Temporal.Instant,
		last: Temporal.Instant,
		timeZone: string,
	) {
		this.#starts = startsFrom(first, last, timeZone);
	}

	count(): number {
		return this.#starts.length;
	}

	startOf(week: number): Temporal.Instant {
		return itemAt(this.#starts, week);
	}

	// A moment before the first week is in the first.
	weekOf(moment: Temporal.Instant): number {
		const week = this.#starts.findLastIndex(
			(start) => !isBefore(moment, start),
		);
		return Math.max(week, 0);
	}

	// The parts of the stretch, one for each week it touches.
	cut(stretch: Stretch): WeekPiece[] {
		const pieces: WeekPiece[] = [];
		for (
			let week = this.weekOf(stretch.from);
			week < this.count() && isBefore(this.startOf(week), stretch.to);
			week++
		) {
			pieces.push({ week, stretch: this.#partIn(week, stretch) });
		}
		return pieces;
	}

	#partIn(week: number, stretch: Stretch): Stretch {
		const isLast = week === this.count() - 1;
		return {
			from: laterOf(stretch.from, this.startOf(week)),
			to: isLast ? stretch.to : earlierOf(stretch.to, this.startOf(week + 1)),
		};
	}
}

function startsFrom(
	first: Temporal.Instant,
	last: Temporal.Instant,
	timeZone: string,
): Temporal.Instant[] {
	const starts: Temporal.Instant[] = [];
	let start = mondayOf(first.toZonedDateTimeISO(timeZone));
	do {
		starts.push(start.toInstant());
		start = start.add({ weeks: 1 }).startOfDay();
	} while (!isBefore(last, start.toInstant()));
	return starts;
}

// Where the Monday of the moment's week starts.
function mondayOf(moment: Temporal.ZonedDateTime): Temporal.ZonedDateTime {
	return moment.subtract({ days: moment.dayOfWeek - 1 }).startOfDay();
}
