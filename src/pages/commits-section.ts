import type { CommitAnswer } from "./commit-answer.ts";
import { commitIdLink } from "./commit-link.ts";
import { branchText, commitWhoText } from "./commit-text.ts";
import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import { commitStateMark } from "./marks.ts";
import { panel } from "./panel.ts";
import type { TimeText } from "./time-text.ts";

// The commits that name a work item, in the order of the answer, which is
// oldest first. A message is text: an id in it is no link.
export class CommitsSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(commits: readonly CommitAnswer[]): Html {
		const heading = countedHeading("Commits", commits.length);
		if (commits.length === 0) {
			return panel(heading, html`<p class="muted">No commits.</p>`);
		}
		return panel(
			heading,
			html`<table>
<thead><tr><th>Time</th><th>Commit</th><th>Branch</th><th>Message</th><th>Who</th><th>State</th></tr></thead>
<tbody>${commits.map((commit) => this.#row(commit))}</tbody>
</table>`,
		);
	}

	#row(commit: CommitAnswer): Html {
		const branch = commit.branch === undefined ? "" : branchText(commit.branch);
		return html`<tr><td class="time">${this.#times.clockTime(commit.at)}</td><td>${commitIdLink(commit)}</td><td>${branch}</td><td>${commit.message}</td><td>${commitWhoText(this.#project, commit)}</td><td>${commitStateMark(commit.state)}</td></tr>
`;
	}
}
