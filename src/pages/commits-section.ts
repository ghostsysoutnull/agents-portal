import type { CommitAnswer } from "./commit-answer.ts";
import { commitIdLink } from "./commit-link.ts";
import { branchText, commitWhoText } from "./commit-text.ts";
import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import { commitStateMark, type OnBranchState } from "./marks.ts";
import { panel } from "./panel.ts";
import { countedText } from "./quality-text.ts";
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
		const onBranch = commits.filter(isOnBranch);
		const offBranch = commits.filter((commit) => !isOnBranch(commit));
		return panel(
			heading,
			html`${this.#onBranchTable(onBranch)}${this.#fold(offBranch)}`,
		);
	}

	#onBranchTable(commits: readonly OnBranchCommit[]): Html {
		if (commits.length === 0) {
			return html``;
		}
		return html`<table>
<thead><tr><th>Time</th><th>Commit</th><th>Branch</th><th>Message</th><th>Who</th><th>State</th></tr></thead>
<tbody>${commits.map(
			(
				commit,
			) => html`<tr>${this.#cells(commit)}<td>${commitStateMark(commit.state)}</td></tr>
`,
		)}</tbody>
</table>`;
	}

	#fold(commits: readonly CommitAnswer[]): Html {
		if (commits.length === 0) {
			return html``;
		}
		return html`<details class="off-branch"><summary class="muted">${countedText(commits.length, "commit", "commits")} no longer on a branch</summary>
<table>
<thead><tr><th>Time</th><th>Commit</th><th>Branch</th><th>Message</th><th>Who</th></tr></thead>
<tbody>${commits.map(
			(commit) => html`<tr>${this.#cells(commit)}</tr>
`,
		)}</tbody>
</table>
</details>`;
	}

	#cells(commit: CommitAnswer): Html {
		const branch = commit.branch === undefined ? "" : branchText(commit.branch);
		return html`<td class="time">${this.#times.clockTime(commit.at)}</td><td>${commitIdLink(commit)}</td><td>${branch}</td><td>${commit.message}</td><td>${commitWhoText(this.#project, commit)}</td>`;
	}
}

type OnBranchCommit = CommitAnswer & { readonly state: OnBranchState };

function isOnBranch(commit: CommitAnswer): commit is OnBranchCommit {
	return commit.state !== "on-no-branch";
}
