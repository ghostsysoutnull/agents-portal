import { lengthBetween } from "../length-text.ts";
import { listText } from "../list-text.ts";
import type {
	EditedField,
	FeedEntry,
	FindingsSortedEntry,
	ItemPlacedDetails,
	ItemPlacedInEpicDetails,
	MessageEntry,
	NamedWorkItem,
	SubAgentFinishedEntry,
	SuggestionStateSetEntry,
	WorktreeEntry,
} from "./activity-answer.ts";
import { shortCommitId } from "./commit-text.ts";
import { oneLineOf } from "./excerpt.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import { nounText } from "./quality-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The slice or the epic a work item was placed in and the one it left: one of
// them at least.
export type PlacingEnds<End> =
	| { readonly into: End; readonly from?: End }
	| { readonly into?: undefined; readonly from: End };

// A slice or an epic as a sentence names it: its number, and its title now
// when the entry has it.
export type PlaceNamed = {
	readonly number: number;
	readonly title?: string;
};

// Writes one plain sentence for each thing that happened, for the feed and for
// a work item's history alike. Each work item it names links to its Item page,
// except the one the page is about, which goes without saying, each slice to
// its Slice page and each epic to its Epic page. A work item's title, when the
// entry has it, follows its link.
export class FeedSentences {
	readonly #project: string;
	readonly #ownItem: string | undefined;
	readonly #slices: GroupLinks;
	readonly #epics: GroupLinks;

	constructor(project: string, ownItem?: string) {
		this.#project = project;
		this.#ownItem = ownItem;
		this.#slices = new GroupLinks(SLICE, project);
		this.#epics = new GroupLinks(EPIC, project);
	}

	write(entry: FeedEntry): Html {
		switch (entry.what) {
			case "session-took-lead":
				return html`took the lead`;
			case "session-handed-off":
				return html`handed off`;
			case "session-found-dead":
				return html`was found dead`;
			case "session-came-back":
				return html`came back`;
			case "item-created":
				return this.#about("created", entry);
			case "defect-filed":
				return this.#about("filed the defect", entry);
			case "item-claimed":
				return this.#about("claimed", entry);
			case "item-released":
				return this.#about("released", entry);
			case "item-finished":
				return this.#about("finished", entry);
			case "item-archived":
				return this.#about("archived", entry);
			case "item-restored":
				return this.#broughtBack(entry);
			case "item-edited":
				return this.#about(changedText(entry.changed), entry, "of");
			case "note-added":
				return this.#about("added a note", entry, "to");
			case "finding-recorded":
				return this.#about("recorded a finding", entry, "on");
			case "finding-rejected":
				return this.#about("rejected a finding", entry, "on");
			case "finding-withdrawn":
				return this.#about("withdrew a finding", entry, "on");
			case "cause-recorded":
				return this.#about(
					html`recorded ${this.#name(entry.cause, entry.causeTitle)} as the cause`,
					entry,
					"of",
				);
			case "item-placed":
				return this.#placedInSlice(entry);
			case "item-placed-in-epic":
				return this.#placedInEpic(entry);
			case "slice-created":
				return html`created ${this.#slices.link(entry.slice, entry.sliceTitle)}`;
			case "slice-archived":
				return html`archived ${this.#slices.link(entry.slice, entry.sliceTitle)}`;
			case "slice-restored":
				return html`brought ${this.#slices.link(entry.slice, entry.sliceTitle)} back`;
			case "slice-edited":
				return html`${changedText(entry.changed)} of ${this.#slices.link(entry.slice, entry.sliceTitle)}`;
			case "slices-ordered":
				return html`put the slices in order`;
			case "order-set":
				return html`put ${workItemsText(entry.items.length)} first in the open work`;
			case "epic-created":
				return html`created ${this.#epics.link(entry.epic, entry.epicTitle)}`;
			case "epic-archived":
				return html`archived ${this.#epics.link(entry.epic, entry.epicTitle)}`;
			case "epic-restored":
				return html`brought ${this.#epics.link(entry.epic, entry.epicTitle)} back`;
			case "epic-edited":
				return html`${changedText(entry.changed)} of ${this.#epics.link(entry.epic, entry.epicTitle)}`;
			case "sub-agent-started":
				return html`${aSubAgent(entry.subAgentType)} started`;
			case "sub-agent-finished":
				return html`${subAgentFinishedText(entry)}`;
			case "telegram-switched":
				return html`switched Telegram ${entry.on ? "on" : "off"}`;
			case "findings-sorted":
				return html`${sortedText(entry)}`;
			case "suggestion-made":
				return html`made suggestion ${entry.suggestion}`;
			case "suggestion-state-set":
				return html`${stateSetText(entry)}`;
			case "kind-created":
				return html`made the kind of fault "${entry.name}"`;
			case "clone-located":
				return html`made the clone known at ${entry.folder}`;
			case "worktree-made":
				return html`${worktreeText(`made the worktree ${entry.worktree}`, entry)}`;
			case "worktree-brought-up-to-date":
				return html`${worktreeText(`brought the worktree ${entry.worktree} up to date`, entry)}`;
			case "worktree-removed":
				return html`${worktreeText(`removed the worktree ${entry.worktree}`, entry)}`;
			case "message-sent":
				return html`${this.toldYou(entry)}: ${oneLineOf(entry.text)}`;
		}
	}

	// A message's sentence without its text: "told you", or such as "told
	// you, on AP-288 (A link "Help" on every page)".
	toldYou({ item, itemTitle }: MessageEntry): Html {
		return item === undefined
			? html`told you`
			: html`told you, on ${this.#name(item, itemTitle)}`;
	}

	// Such as "added a note to AP-7", or "added a note" on AP-7's own page.
	#about(
		says: Html | string,
		named: NamedWorkItem,
		preposition?: string,
	): Html {
		if (named.item === this.#ownItem) {
			return html`${says}`;
		}
		const before =
			preposition === undefined ? says : html`${says} ${preposition}`;
		return html`${before} ${this.#name(named.item, named.itemTitle)}`;
	}

	// Such as "brought AP-7 back", or "brought back" on AP-7's own page.
	#broughtBack(named: NamedWorkItem): Html {
		if (named.item === this.#ownItem) {
			return html`brought back`;
		}
		return html`brought ${this.#name(named.item, named.itemTitle)} back`;
	}

	#placedInSlice(placing: ItemPlacedDetails & NamedWorkItem): Html {
		const ends = sliceEndsOf(placing);
		return this.#placed(
			placing,
			namedEnds(ends, ({ number, title }) => this.#slices.link(number, title)),
		);
	}

	#placedInEpic(placing: ItemPlacedInEpicDetails & NamedWorkItem): Html {
		const ends = epicEndsOf(placing);
		return this.#placed(
			placing,
			namedEnds(ends, ({ number, title }) => this.#epics.link(number, title)),
		);
	}

	// Such as "moved AP-7 from slice 2 to slice 3", or "moved it from epic 1
	// to epic 2" on AP-7's own page.
	#placed(named: NamedWorkItem, ends: PlacingEnds<Html | string>): Html {
		const it =
			named.item === this.#ownItem
				? "it"
				: this.#link(named.item, named.itemTitle);
		if (ends.into === undefined) {
			return html`took ${it} out of ${ends.from}`;
		}
		if (ends.from === undefined) {
			return html`placed ${it} in ${ends.into}`;
		}
		return html`moved ${it} from ${ends.from} to ${ends.into}`;
	}

	#name(item: string, title?: string): Html | string {
		return item === this.#ownItem ? item : this.#link(item, title);
	}

	// Such as "AP-7 (The portal records commits)", or "AP-7" with no title.
	#link(item: string, title?: string): Html {
		const link = workItemLink(this.#project, item);
		if (title === undefined) {
			return link;
		}
		return html`${link} <span class="muted">(${title})</span>`;
	}
}

// Such as "changed the title", "changed the title and the kind", or "changed
// the title, the description and the kind".
export function changedText(changed: readonly EditedField[]): string {
	return `changed ${listText(changed.map((field) => `the ${field}`))}`;
}

export function sliceEndsOf(
	placing: ItemPlacedDetails,
): PlacingEnds<PlaceNamed> {
	if (!("slice" in placing)) {
		return { from: placeNamed(placing.from, placing.fromTitle) };
	}
	return {
		into: placeNamed(placing.slice, placing.sliceTitle),
		...leftBy(placing),
	};
}

export function epicEndsOf(
	placing: ItemPlacedInEpicDetails,
): PlacingEnds<PlaceNamed> {
	if (!("epic" in placing)) {
		return { from: placeNamed(placing.from, placing.fromTitle) };
	}
	return {
		into: placeNamed(placing.epic, placing.epicTitle),
		...leftBy(placing),
	};
}

function leftBy({
	from,
	fromTitle,
}: {
	readonly from?: number;
	readonly fromTitle?: string;
}): { readonly from?: PlaceNamed } {
	return from === undefined ? {} : { from: placeNamed(from, fromTitle) };
}

function placeNamed(number: number, title?: string): PlaceNamed {
	return { number, title };
}

function namedEnds(
	ends: PlacingEnds<PlaceNamed>,
	nameOf: (place: PlaceNamed) => Html | string,
): PlacingEnds<Html | string> {
	if (ends.into === undefined) {
		return { from: nameOf(ends.from) };
	}
	const { into, from } = ends;
	return from === undefined
		? { into: nameOf(into) }
		: { into: nameOf(into), from: nameOf(from) };
}

// Such as "1 work item" or "3 work items".
function workItemsText(count: number): string {
	return count === 1 ? "1 work item" : `${count} work items`;
}

// Such as "sorted 1 finding into 1 kind of fault", or "sorted 12 findings
// into 3 kinds of fault".
function sortedText({ findingCount, kindCount }: FindingsSortedEntry): string {
	const findings = nounText(findingCount, "finding", "findings");
	const kinds = nounText(kindCount, "kind", "kinds");
	return `sorted ${findingCount} ${findings} into ${kindCount} ${kinds} of fault`;
}

// Such as "put suggestion 7 into effect with commit 1a2b3c4", "judged
// suggestion 7 as helped" or "withdrew suggestion 7". A suggestion's number
// has no thousands separated, as the agents' text writes it.
function stateSetText(entry: SuggestionStateSetEntry): string {
	const suggestion = `suggestion ${entry.suggestion}`;
	switch (entry.state) {
		case "in-effect":
			return `put ${suggestion} into effect with commit ${shortCommitId(entry.commit)}`;
		case "helped":
			return `judged ${suggestion} as helped`;
		case "withdrawn":
			return `withdrew ${suggestion}`;
	}
}

// Such as "the reviewer sub-agent ran for 1 min 28 s", or "the reviewer
// sub-agent finished" when its start is not known.
function subAgentFinishedText({
	at,
	startedAt,
	subAgentType,
}: SubAgentFinishedEntry & Pick<FeedEntry, "at">): string {
	const subAgent = `the ${subAgentType} sub-agent`;
	if (startedAt === undefined) {
		return `${subAgent} finished`;
	}
	return `${subAgent} ran for ${lengthBetween(startedAt, at)}`;
}

const WORKTREE_PLACES: Readonly<
	Record<NonNullable<WorktreeEntry["where"]>, string>
> = {
	page: "from the Worktrees page",
	terminal: "at the terminal",
};

// What was done to a worktree, then where it was asked, then whether its steps
// failed: such as "made the worktree ui at the terminal, and its steps failed".
function worktreeText(done: string, { where, steps }: WorktreeEntry): string {
	const place = where === undefined ? "" : ` ${WORKTREE_PLACES[where]}`;
	const failed = steps === "failed" ? ", and its steps failed" : "";
	return `${done}${place}${failed}`;
}

// Such as "a developer sub-agent", "an Explore sub-agent", or "a sub-agent"
// while its type is not known.
function aSubAgent(type?: string): string {
	if (type === undefined) {
		return "a sub-agent";
	}
	const article = /^[aeiou]/i.test(type) ? "an" : "a";
	return `${article} ${type} sub-agent`;
}
