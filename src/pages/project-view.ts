import { EPICS, GroupsSection, SLICES } from "./groups-section.ts";
import { type Html, html } from "./html.ts";
import { LastHandoffSection } from "./last-handoff-section.ts";
import { NowSection } from "./now-section.ts";
import { framedPage } from "./page-frame.ts";
import { pathLinksTo } from "./path-links.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import { ProjectHead } from "./project-head.ts";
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
		return framedPage({
			title: this.#answer.project.name,
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const answer = this.#answer;
		const { key } = answer.project;
		const lists = new WorkItemLists(this.#times, key, answer.slices);
		const head = new ProjectHead(this.#times, this.#searchText);
		return html`${head.render(answer)}
${this.#search === undefined ? html`` : new SearchSection(this.#times, key).render(this.#searchText, this.#search)}
<div class="two">
${new NowSection(this.#times, key).render(answer.sessions, answer.deadSessions)}
${new LastHandoffSection(this.#times, key, pathLinksTo(answer.repositoryWeb)).render(answer.lastHandoff)}
</div>
<div class="two">
${new GroupsSection(SLICES, key).render(answer.slices)}
${new GroupsSection(EPICS, key).render(answer.epics)}
</div>
${lists.renderStarted(answer.startedItems)}
${lists.renderOpen(answer.openItems)}
${lists.renderRecentlyDone(answer.recentlyDone, answer.archivedSlices ?? [])}
${new RecentSessionsSection(this.#times, key).render(answer.recentSessions)}`;
	}
}
