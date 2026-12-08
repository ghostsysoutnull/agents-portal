import {
	type ActivityEntry,
	isQuestionEntry,
	isRepositoryEntry,
} from "./activity-answer.ts";
import { FeedSentences } from "./feed-sentences.ts";
import { questionLineOf } from "./question-lines.ts";
import { type FeedLine, repositoryLineOf } from "./repository-lines.ts";
import { entryWhoText } from "./who-text.ts";

// What the lines are written from: the entry as it came, or the entry
// without the name of its session.
type ShownEntry = (entry: ActivityEntry) => ActivityEntry;

// Who did what an entry of a project's feed tells, and the sentence that
// tells it, without the mark, the place or the first words shown under it.
export class FeedLines {
	readonly #project: string;
	readonly #sentences: FeedSentences;
	readonly #shown: ShownEntry;

	// The lines as the pages write them: each session with its name.
	static withSessionNames(project: string): FeedLines {
		return new FeedLines(project, (entry) => entry);
	}

	// The lines with each session by its number alone. The messages on
	// Telegram start from these, and write the session's name on the session's
	// own line above them.
	static withSessionNumbers(project: string): FeedLines {
		return new FeedLines(project, withoutSessionName);
	}

	constructor(project: string, shown: ShownEntry) {
		this.#project = project;
		this.#sentences = new FeedSentences(project);
		this.#shown = shown;
	}

	write(given: ActivityEntry): FeedLine {
		const entry = this.#shown(given);
		if (isRepositoryEntry(entry)) {
			return repositoryLineOf(entry, this.#project);
		}
		if (isQuestionEntry(entry)) {
			return questionLineOf(entry, this.#project);
		}
		return {
			who: entryWhoText(this.#project, entry),
			sentence: this.#sentences.write(entry),
		};
	}
}

function withoutSessionName(entry: ActivityEntry): ActivityEntry {
	return "sessionName" in entry ? { ...entry, sessionName: undefined } : entry;
}
