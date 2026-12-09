import { listText } from "../list-text.ts";
import type {
	CommitRecordedEntry,
	PushRecordedEntry,
	RepositoryEntry,
} from "./activity-answer.ts";
import { commitIdLink } from "./commit-link.ts";
import { branchText, commitWhoText } from "./commit-text.ts";
import { type Html, html } from "./html.ts";
import { messageWithLinks } from "./message-links.ts";

// What a line of the feed says: who did it, and what happened.
export type FeedLine = {
	readonly who: Html;
	readonly sentence: Html;
};

// Git does not say who pushed. The commits that arrived pushed are counted
// together, and the answer gives no author for them.
const NO_WHO = html``;

// The line of a commit or of a push. In a commit's message, the ids of the
// work items it names are links.
export function repositoryLineOf(
	entry: RepositoryEntry,
	project: string,
): FeedLine {
	switch (entry.what) {
		case "commit-recorded":
			return {
				who: commitWhoText(project, entry),
				sentence: commitSentence(entry, project),
			};
		case "commits-arrived-pushed":
			return { who: NO_WHO, sentence: html`${arrivedText(entry.count)}` };
		case "push-recorded":
			return { who: NO_WHO, sentence: html`${pushText(entry)}` };
	}
}

// Such as "committed 7aa737f on main: AP-7: the head", with the short id a
// link when the commit has a page on GitHub, " on main" left out for a commit
// of no branch, ": " for an empty message, and the mark "(names no work item)"
// last.
function commitSentence(entry: CommitRecordedEntry, project: string): Html {
	const branch =
		entry.branch === undefined ? "" : ` on ${branchText(entry.branch)}`;
	const message =
		entry.message === ""
			? ""
			: html`: ${messageWithLinks(project, entry.message, entry.items ?? [])}`;
	const mark = entry.namesNoWorkItem
		? html` <span class="muted">(names no work item)</span>`
		: html``;
	return html`committed ${commitIdLink({ id: entry.commit, web: entry.web })}${branch}${message}${mark}`;
}

// Such as "61 commits arrived that were already pushed".
function arrivedText(count: number): string {
	return count === 1
		? "1 commit arrived that was already pushed"
		: `${count} commits arrived that were already pushed`;
}

// Such as "3 commits were pushed to origin/main and origin/next".
function pushText({ count, branches }: PushRecordedEntry): string {
	const pushed =
		count === 1 ? "1 commit was pushed" : `${count} commits were pushed`;
	return `${pushed} to ${listText(branches.map(branchText))}`;
}
