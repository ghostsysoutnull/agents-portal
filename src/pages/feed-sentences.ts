import type {
	EditedField,
	FeedEntry,
	ItemPlacedDetails,
} from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { sliceLink } from "./slice-text.ts";
import { workItemLink } from "./work-item-link.ts";

// Writes one plain sentence for each thing that happened, for the feed and for
// a work item's history alike. Each work item it names links to its Item page,
// except the one the page is about, which goes without saying, and each slice
// to its Slice page.
export class FeedSentences {
	readonly #project: string;
	readonly #ownItem: string | undefined;

	constructor(project: string, ownItem?: string) {
		this.#project = project;
		this.#ownItem = ownItem;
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
				return this.#about("created", entry.item);
			case "defect-filed":
				return this.#about("filed the defect", entry.item);
			case "item-claimed":
				return this.#about("claimed", entry.item);
			case "item-finished":
				return this.#about("finished", entry.item);
			case "item-edited":
				return this.#about(changedText(entry.changed), entry.item, "of");
			case "note-added":
				return this.#about("added a note", entry.item, "to");
			case "finding-recorded":
				return this.#about("recorded a finding", entry.item, "on");
			case "finding-rejected":
				return this.#about("rejected a finding", entry.item, "on");
			case "finding-withdrawn":
				return this.#about("withdrew a finding", entry.item, "on");
			case "cause-recorded":
				return this.#about(
					html`recorded ${this.#name(entry.cause)} as the cause`,
					entry.item,
					"of",
				);
			case "item-placed":
				return this.#placed(entry);
			case "slice-created":
				return html`created ${this.#slice(entry.slice)}`;
			case "slice-edited":
				return html`${changedText(entry.changed)} of ${this.#slice(entry.slice)}`;
			case "slices-ordered":
				return html`put the slices in order`;
			case "sub-agent-started":
				return html`${aSubAgent(entry.subAgentType)} started`;
			case "sub-agent-finished":
				return html`the ${entry.subAgentType} sub-agent finished`;
		}
	}

	// Such as "added a note to AP-7", or "added a note" on AP-7's own page.
	#about(says: Html | string, item: string, preposition?: string): Html {
		if (item === this.#ownItem) {
			return html`${says}`;
		}
		const before =
			preposition === undefined ? says : html`${says} ${preposition}`;
		return html`${before} ${this.#name(item)}`;
	}

	// Such as "moved AP-7 from slice 2 to slice 3", or "moved it from slice 2
	// to slice 3" on AP-7's own page.
	#placed(placing: ItemPlacedDetails): Html {
		const named =
			placing.item === this.#ownItem
				? "it"
				: workItemLink(this.#project, placing.item);
		if (!("slice" in placing)) {
			return html`took ${named} out of ${this.#slice(placing.from)}`;
		}
		if (placing.from === undefined) {
			return html`placed ${named} in ${this.#slice(placing.slice)}`;
		}
		return html`moved ${named} from ${this.#slice(placing.from)} to ${this.#slice(placing.slice)}`;
	}

	#name(item: string): Html | string {
		return item === this.#ownItem ? item : workItemLink(this.#project, item);
	}

	#slice(slice: number): Html {
		return sliceLink(this.#project, slice);
	}
}

// Such as "changed the title", "changed the title and the kind", or "changed
// the title, the description and the kind".
export function changedText(changed: readonly EditedField[]): string {
	const named = changed.map((field) => `the ${field}`);
	const last = named.pop();
	const before = named.length === 0 ? "" : `${named.join(", ")} and `;
	return `changed ${before}${last}`;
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
