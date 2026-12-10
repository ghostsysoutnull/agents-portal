import type { ProjectIdentity } from "./activity-head.ts";
import { CloneFolders } from "./clone-folders.ts";
import { cloneLine } from "./clone-line.ts";
import { type Html, html } from "./html.ts";
import { placeHead } from "./location-head.ts";
import { newWorktreePanel } from "./new-worktree-panel.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";
import { SAID_ID, worktreeChangesScript } from "./worktree-changes-script.ts";
import type { WorktreesAnswer } from "./worktrees-answer.ts";
import { WorktreesTable } from "./worktrees-table.ts";

const HEADING = "Worktrees";

// Where the page says once what a change did, above the table.
const SAID_AREA = html`<div id="${SAID_ID}"></div>`;

type Listed = Extract<WorktreesAnswer, { readonly worktrees: unknown }>;
type NotListed = Exclude<WorktreesAnswer, Listed>;

// The Worktrees page: a project's clone and its worktrees, as of when it was
// loaded, made from what its worktrees address answers.
export class WorktreesView {
	readonly #project: ProjectIdentity;
	readonly #answer: WorktreesAnswer;
	readonly #times: TimeText;

	constructor(
		project: ProjectIdentity,
		answer: WorktreesAnswer,
		timeZone: string,
	) {
		this.#project = project;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const head = placeHead(this.#times, {
			project: this.#project,
			asOf: this.#answer.asOf,
			place: HEADING,
			marked: "worktrees",
		});
		return framedPage({
			title: `${this.#project.key} ${HEADING}`,
			main: html`${head}
${this.#panels(this.#answer)}
${worktreeChangesScript(this.#project.key)}`,
			mainClass: "wide",
		});
	}

	// A clone listed has the panel that makes a worktree, under its own.
	#panels(answer: WorktreesAnswer): Html {
		if ("worktrees" in answer) {
			return html`${panel(countedHeading(answer), this.#listed(answer))}
${newWorktreePanel(this.#project.key, answer.clone)}`;
		}
		return panel(
			html`${HEADING}`,
			html`${SAID_AREA}
${notListedLines(answer)}`,
		);
	}

	#listed(listed: Listed): Html {
		const folders = new CloneFolders(listed.clone.folder);
		const table = new WorktreesTable({
			project: this.#project.key,
			times: this.#times,
			folders,
			isChanging: listed.clone.changing,
		});
		return html`${cloneLine(this.#times, folders, listed)}
${changingLine(listed)}
${SAID_AREA}
${table.render(listed.worktrees)}`;
	}
}

// Every worktree listed but the main folder, those gone and those with no
// name included.
function countedHeading({ worktrees }: Listed): Html {
	const beside = worktrees.filter(({ main }) => !main).length;
	const count = beside === 0 ? "none" : countText(beside);
	return html`${HEADING} <span class="count">${count} beside the main folder</span>`;
}

function changingLine({ clone }: Listed): Html {
	return clone.changing
		? html`<p class="amber">A worktree of this clone is being changed. Reload to see when it is done.</p>`
		: html``;
}

function notListedLines({ clone, command }: NotListed): Html {
	if (clone === null) {
		return html`<p>The portal does not know where this project's clone is. Run this in the clone:</p>
<p><code>${command}</code></p>`;
	}
	if ("gone" in clone) {
		return html`<p>The clone was at <code>${clone.folder}</code>, and is not there now. Run this in the clone where it is now:</p>
<p><code>${command}</code></p>`;
	}
	return html`<p>The worktrees of the clone at <code>${clone.folder}</code> could not be read: ${clone.failure}</p>`;
}
