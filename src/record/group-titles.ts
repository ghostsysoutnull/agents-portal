import { EPIC_RECORDING } from "./epics.ts";
import type { RecordedEvent } from "./event.ts";
import type { GroupField } from "./groupings.ts";
import { type Group, groupsIn } from "./groups.ts";
import { SLICE_RECORDING } from "./slices.ts";

// The titles that name the slices and the epics a sentence says: `sliceTitle`
// beside `slice`, `epicTitle` beside `epic` and `fromTitle` beside `from`.
export type GroupTitleKeys = {
	readonly sliceTitle?: string;
	readonly epicTitle?: string;
	readonly fromTitle?: string;
};

// The numbers an event or an entry of those kinds names.
type GroupNumbers = {
	readonly slice?: number;
	readonly epic?: number;
	readonly from?: number;
};

type Place = {
	readonly numberKey: GroupField;
	readonly titleKey: "sliceTitle" | "epicTitle";
};

const IN_SLICE: Place = { numberKey: "slice", titleKey: "sliceTitle" };
const IN_EPIC: Place = { numberKey: "epic", titleKey: "epicTitle" };

// The kinds that name a slice or an epic, and which of the two.
const PLACES: ReadonlyMap<string, Place> = new Map([
	["slice-created", IN_SLICE],
	["slice-edited", IN_SLICE],
	["item-placed", IN_SLICE],
	["slice-archived", IN_SLICE],
	["slice-restored", IN_SLICE],
	["epic-created", IN_EPIC],
	["epic-edited", IN_EPIC],
	["epic-archived", IN_EPIC],
	["epic-restored", IN_EPIC],
	["item-placed-in-epic", IN_EPIC],
]);

// The title each slice and each epic of one project has now, read once for an
// answer, so that no entry or event reads the log again.
export class GroupTitles {
	readonly #slices: ReadonlyMap<number, string>;
	readonly #epics: ReadonlyMap<number, string>;

	// From the events of one project, read once.
	constructor(events: readonly RecordedEvent[]) {
		this.#slices = titlesOf(groupsIn(events, SLICE_RECORDING));
		this.#epics = titlesOf(groupsIn(events, EPIC_RECORDING));
	}

	// The keys for an entry of the feed of that kind. None for another kind, and
	// none for a number no slice or epic has.
	keysFor(kind: string, numbers: GroupNumbers): GroupTitleKeys {
		const place = PLACES.get(kind);
		if (place === undefined) {
			return {};
		}
		const titles = place === IN_SLICE ? this.#slices : this.#epics;
		return {
			...titleKey(place.titleKey, titles, numbers[place.numberKey]),
			...titleKey("fromTitle", titles, numbers.from),
		};
	}

	// An event of a history with the keys in its details.
	withTitlesIn<
		Event extends { readonly kind: string; readonly details: object },
	>(event: Event): Event {
		// The details of the other kinds have none of the numbers, and so get no key.
		const keys = this.keysFor(event.kind, event.details as GroupNumbers);
		return { ...event, details: { ...event.details, ...keys } };
	}
}

function titlesOf(groups: readonly Group[]): ReadonlyMap<number, string> {
	return new Map(groups.map(({ number, title }) => [number, title]));
}

function titleKey(
	key: keyof GroupTitleKeys,
	titles: ReadonlyMap<number, string>,
	number: number | undefined,
): GroupTitleKeys {
	const title = number === undefined ? undefined : titles.get(number);
	return title === undefined ? {} : { [key]: title };
}
