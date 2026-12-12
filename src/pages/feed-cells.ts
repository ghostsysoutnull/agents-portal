import {
	type ActivityEntry,
	type FeedEntry,
	isQuestionEntry,
	isRepositoryEntry,
	type WorkItemPlace,
} from "./activity-answer.ts";
import { FeedLines } from "./feed-lines.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedMark } from "./marks.ts";
import { PlaceText } from "./place-text.ts";
import type { FeedLine } from "./repository-lines.ts";
import { saidLineOf } from "./said-line.ts";
import type { TimeText } from "./time-text.ts";

// The cells of a line of a project's feed, with every link into the project:
// the time, then who and what happened, a plain sentence after a mark for
// what happened, which names the work item it is about, then where that work
// item is now, and under it the first words of a note, a finding or a
// handoff. A commit, a push and a question name no work item, and their
// sentences say all.
export class FeedCells {
	readonly #times: TimeText;
	readonly #lines: FeedLines;
	readonly #places: PlaceText;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#lines = FeedLines.withSessionNames(project);
		this.#places = new PlaceText(project);
	}

	timeCell({ at }: ActivityEntry): Html {
		return html`<td class="time">${this.#times.clockTime(at)}</td>`;
	}

	whoAndWhatCells(entry: ActivityEntry): Html {
		const { who, sentence } = this.#lineOf(entry);
		return html`<td class="who">${who}</td><td>${whatHappenedMark(entry.what)} ${sentence}</td>`;
	}

	#lineOf(entry: ActivityEntry): FeedLine {
		const { who, sentence } = this.#lines.write(entry);
		if (isRepositoryEntry(entry) || isQuestionEntry(entry)) {
			return { who, sentence };
		}
		return {
			who,
			sentence: html`${sentence}${this.#where(entry)}${saidLineOf(entry)}`,
		};
	}

	// Smaller than the sentence, and nothing at all for a work item in neither.
	#where(entry: FeedEntry): Html {
		const place = this.#places.write(placeOf(entry));
		return place.toString() === ""
			? place
			: html`<span class="where">${place}</span>`;
	}
}

// A placing's sentence names a slice or an epic already, so its line has no
// place.
function placeOf(entry: FeedEntry): WorkItemPlace {
	if (entry.what === "item-placed" || entry.what === "item-placed-in-epic") {
		return {};
	}
	return { slice: entry.itemSlice, epic: entry.itemEpic };
}
