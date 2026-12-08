import { type ActivityEntry, isRepositoryEntry } from "./activity-answer.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { type FeedLine, repositoryLineOf } from "./repository-lines.ts";
import { entryWhoText } from "./who-text.ts";

// Who did what an entry of a project's feed tells, and the sentence that
// tells it, without the mark, the place or the first words shown under it.
export class FeedLines {
	readonly #project: string;
	readonly #sentences: FeedSentences;

	constructor(project: string) {
		this.#project = project;
		this.#sentences = new FeedSentences(project);
	}

	write(entry: ActivityEntry): FeedLine {
		if (isRepositoryEntry(entry)) {
			return repositoryLineOf(entry, this.#project);
		}
		return {
			who: entryWhoText(this.#project, entry),
			sentence: this.#sentences.write(entry),
		};
	}
}
