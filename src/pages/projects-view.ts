import { asOfClock } from "./as-of-clock.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { pagesRow } from "./pages-row.ts";
import { panel } from "./panel.ts";
import { ProjectRow } from "./project-row.ts";
import type { StandingsAnswer } from "./standings-answer.ts";
import { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";

const PORTAL_NAME = "Agents Portal";

// The Projects page, the portal's first: every project and how it stands, as
// of when it was loaded, made from what the standings address answers.
export class ProjectsView {
	readonly #answer: StandingsAnswer;
	readonly #times: TimeText;

	constructor(answer: StandingsAnswer, timeZone: string) {
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({
			title: PORTAL_NAME,
			main: html`${this.#head()}
${panel(html`Projects`, this.#list())}`,
			mainClass: "wide",
		});
	}

	#head(): Html {
		return html`<header class="page-head project-head">
${pagesRow({ marked: "all-projects" })}
<div class="title">
<h1>Projects</h1>
${howManyLine(this.#answer.projects.length)}
</div>
<div class="status">
${asOfClock(this.#times, this.#answer.asOf)}
</div>
</header>`;
	}

	#list(): Html {
		const { projects } = this.#answer;
		if (projects.length === 0) {
			return html`<p class="muted">No project yet.</p>`;
		}
		const row = new ProjectRow(this.#times);
		return html`<table class="projects">
<thead><tr><th>Project</th><th>Work items</th><th>Done</th><th class="number">Open defects</th><th class="number">Live sessions</th><th>Last handoff</th></tr></thead>
<tbody>${projects.map((project) => row.render(project))}</tbody>
</table>`;
	}
}

// Such as "2 projects on this portal.", and nothing with none.
function howManyLine(count: number): Html {
	if (count === 0) {
		return html``;
	}
	const projects = count === 1 ? "project" : "projects";
	return html`<div class="muted small"><p>${countText(count)} ${projects} on this portal.</p></div>`;
}
