import { itemAt } from "./item-at.ts";
import type { Stretch } from "./stretches.ts";
import type { WeekStarts } from "./week-starts.ts";

// The part of a stretch that lies in the week of an entry.
export type EntryPiece<Entry> = {
	readonly entry: Entry;
	readonly stretch: Stretch;
};

// One entry for each week, made empty, which what is dated in a week is put
// into.
export class WeekTable<Entry> {
	readonly #starts: WeekStarts;
	readonly #entries: readonly Entry[];

	constructor(starts: WeekStarts, makeEntry: () => Entry) {
		this.#starts = starts;
		this.#entries = Array.from({ length: starts.count() }, () => makeEntry());
	}

	// The entry of the week that holds the moment.
	at(moment: Temporal.Instant): Entry {
		return itemAt(this.#entries, this.#starts.weekOf(moment));
	}

	// The parts of the stretch, each with the entry of its week.
	cut(stretch: Stretch): EntryPiece<Entry>[] {
		return this.#starts.cut(stretch).map((piece) => ({
			entry: itemAt(this.#entries, piece.week),
			stretch: piece.stretch,
		}));
	}

	each(visit: (entry: Entry) => void): void {
		this.#entries.forEach(visit);
	}

	// Oldest week first.
	map<Result>(
		work: (entry: Entry, startsAt: Temporal.Instant) => Result,
	): Result[] {
		return this.#entries.map((entry, week) =>
			work(entry, this.#starts.startOf(week)),
		);
	}
}
