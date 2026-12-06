import { commitsNotPushedLine } from "./commits-not-pushed-line.ts";
import { EPICS, GroupsSection, SLICES } from "./groups-section.ts";
import { asOfLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { LastHandoffSection } from "./last-handoff-section.ts";
import { statusFigure } from "./marks.ts";
import { NowSection } from "./now-section.ts";
import { framedPage } from "./page-frame.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import { activityPath, totalsPath } from "./project-paths.ts";
import { RecentSessionsSection } from "./recent-sessions-section.ts";
import type { SearchAnswer } from "./search-answer.ts";
import { SearchSection } from "./search-section.ts";
import { TimeText } from "./time-text.ts";
import { WorkItemLists } from "./work-item-lists.ts";

// The Project page: where one project stands, as of when it was loaded, made
// from what its project address answers.
export class ProjectView {
	readonly #answer: ProjectAnswer;
	readonly #times: TimeText;
	readonly #searchText: string;
	readonly #search?: SearchAnswer;

	// The search text is empty, and there is no search answer, when the page
	// did not search.
	constructor(
		answer: ProjectAnswer,
		timeZone: string,
		search: { readonly text: string; readonly answer?: SearchAnswer },
	) {
		this.#answer = answer;
		this.#searchText = search.text;
		this.#search = search.answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({ title: this.#answer.project.name, main: this.#main() });
	}

	#main(): Html {
		const answer = this.#answer;
		const { key } = answer.project;
		const lists = new WorkItemLists(this.#times, key, answer.slices);
		return html`${this.#head()}
${new SearchSection(this.#times, key).render(this.#searchText, this.#search)}
${new NowSection(this.#times, key).render(answer.sessions, answer.deadSessions)}
${new LastHandoffSection(this.#times).render(answer.lastHandoff)}
${new GroupsSection(SLICES, key).render(answer.slices)}
${new GroupsSection(EPICS, key).render(answer.epics)}
${lists.renderStarted(answer.startedItems)}
${lists.renderOpen(answer.openItems)}
${lists.renderRecentlyDone(answer.recentlyDone)}
${new RecentSessionsSection(this.#times).render(answer.recentSessions)}`;
	}

	// The name and the key, when it was loaded, the link to the Activity page,
	// the counts as three figures and a fourth when a work item is archived,
	// and the line on the commits not pushed.
	#head(): Html {
		const { project, asOf, counts, commitsNotPushed } = this.#answer;
		return html`<h1>${project.name} <span class="muted">${project.key}</span></h1>
${asOfLine(this.#times, asOf)}
<p><a href="${activityPath(project.key)}">${project.key} Activity</a></p>
<p><a href="${totalsPath(project.key)}">${project.key} Quality</a></p>
<div class="figures">${statusFigure("open", counts.open)}${statusFigure("started", counts.started)}${statusFigure("done", counts.done)}${archivedFigure(counts.archived)}</div>
${commitsNotPushedLine(commitsNotPushed)}`;
	}
}

// None when no work item is archived.
function archivedFigure(count: number): Html {
	return count === 0 ? html`` : statusFigure("archived", count);
}
