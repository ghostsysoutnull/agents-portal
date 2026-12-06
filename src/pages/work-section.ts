import type { ActivityAnswer, LiveSession } from "./activity-answer.ts";
import { FinishedTodayFold } from "./finished-today-fold.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";
import { UnderWayTable } from "./under-way-table.ts";
import type { StartedWorkItem } from "./work-answer.ts";

// The section "Work" of the Activity page: the work items under way, those
// finished today, and how many open work items wait on the Project page.
// "Under way" is its word for the status started.
export class WorkSection {
	readonly #project: string;
	readonly #underWayTable: UnderWayTable;
	readonly #finishedTodayFold: FinishedTodayFold;

	constructor(times: TimeText, project: string) {
		this.#project = project;
		this.#underWayTable = new UnderWayTable(times, project);
		this.#finishedTodayFold = new FinishedTodayFold(times, project);
	}

	render({ work, sessions }: Pick<ActivityAnswer, "work" | "sessions">): Html {
		return panel(
			headingOf(work.started),
			html`${this.#underWay(work.started, sessions)}
${this.#finishedTodayFold.render(work.doneToday)}
${this.#openWorkLine(work.open)}`,
		);
	}

	#underWay(
		started: readonly StartedWorkItem[],
		sessions: readonly LiveSession[],
	): Html {
		if (started.length === 0) {
			return html`<p class="muted">No work item is under way.</p>`;
		}
		return this.#underWayTable.render(started, sessions);
	}

	// Such as "26 open work items wait on the Project page."
	#openWorkLine(open: number): Html {
		if (open === 0) {
			return html`<p class="muted">No work item is open.</p>`;
		}
		const [workItems, wait] =
			open === 1 ? ["work item", "waits"] : ["work items", "wait"];
		return html`<p><a href="${projectPath(this.#project)}">${open} open ${workItems}</a> <span class="muted">${wait} on the Project page.</span></p>`;
	}
}

function headingOf(started: readonly StartedWorkItem[]): Html {
	if (started.length === 0) {
		return html`Work`;
	}
	return html`Work <span class="count">${underWayText(started)}</span>`;
}

// Such as "4 under way, 3 of them held".
function underWayText(started: readonly StartedWorkItem[]): string {
	const held = started.filter(({ heldBy }) => heldBy !== undefined).length;
	return `${started.length} under way, ${held} of them held`;
}
