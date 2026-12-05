import { asOfLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { LastHandoffSection } from "./last-handoff-section.ts";
import { NowSection } from "./now-section.ts";
import { framedPage } from "./page-frame.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import { activityPath } from "./project-paths.ts";
import { RecentSessionsSection } from "./recent-sessions-section.ts";
import { slicesSection } from "./slices-section.ts";
import { TimeText } from "./time-text.ts";
import { WorkItemLists } from "./work-item-lists.ts";

// The Project page: where one project stands, as of when it was loaded, made
// from what its project address answers.
export class ProjectView {
	readonly #answer: ProjectAnswer;
	readonly #times: TimeText;

	constructor(answer: ProjectAnswer, timeZone: string) {
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({ title: this.#answer.project.name, main: this.#main() });
	}

	#main(): Html {
		const answer = this.#answer;
		const { key } = answer.project;
		const lists = new WorkItemLists(this.#times, key);
		return html`${this.#head()}
${new NowSection(this.#times, key).render(answer.sessions, answer.deadSessions)}
${new LastHandoffSection(this.#times).render(answer.lastHandoff)}
${slicesSection(key, answer.slices)}
${lists.renderStarted(answer.startedItems)}
${lists.renderOpen(answer.openItems, answer.slices)}
${lists.renderRecentlyDone(answer.recentlyDone)}
${new RecentSessionsSection(this.#times).render(answer.recentSessions)}`;
	}

	// The name and the key, when it was loaded, the link to the Activity page,
	// and the counts.
	#head(): Html {
		const { project, asOf, counts } = this.#answer;
		return html`<h1>${project.name} <span class="muted">${project.key}</span></h1>
${asOfLine(this.#times, asOf)}
<p><a href="${activityPath(project.key)}">${project.key} Activity</a></p>
<p>${counts.open} open, ${counts.started} started, ${counts.done} done</p>`;
	}
}
