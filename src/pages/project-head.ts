import { clockHtml } from "./clock-html.ts";
import { commitsNotPushedLine } from "./commits-not-pushed-line.ts";
import { type Html, html } from "./html.ts";
import { statusFigure } from "./marks.ts";
import type { ProjectAnswer } from "./project-answer.ts";
import { activityPath, totalsPath } from "./project-paths.ts";
import { searchForm } from "./search-form.ts";
import type { TimeText } from "./time-text.ts";

const NOT_UPDATING =
	"This page does not update itself. Reload to see it as it is now.";

// The head of the Project page, which stays at the top of the window: on the
// left the project, its counts, its links and the commits not pushed; on the
// right when the page was loaded and the search box.
export class ProjectHead {
	readonly #times: TimeText;
	readonly #searchText: string;

	constructor(times: TimeText, searchText: string) {
		this.#times = times;
		this.#searchText = searchText;
	}

	render({
		project,
		asOf,
		counts,
		commitsNotPushed,
	}: Pick<
		ProjectAnswer,
		"project" | "asOf" | "counts" | "commitsNotPushed"
	>): Html {
		const { key, name } = project;
		return html`<header class="page-head project-head">
<div class="title">
<h1>${name} <span class="key">${key}</span></h1>
<div class="figures mini">${statusFigure("open", counts.open)}${statusFigure("started", counts.started)}${statusFigure("done", counts.done)}${archivedFigure(counts.archived)}</div>
<div class="links"><a href="${activityPath(key)}">Activity</a> <span class="muted">·</span> <a href="${totalsPath(key)}">Quality</a></div>
<div class="muted small">${commitsNotPushedLine(commitsNotPushed)}</div>
</div>
<div class="status">
<div class="freshness asof" title="${NOT_UPDATING}"><span class="muted">As of</span> ${clockHtml(this.#times.clockTime(asOf), "time")} <span class="muted small">· reload to see it now</span></div>
${searchForm(key, this.#searchText)}
</div>
</header>`;
	}
}

// None when no work item is archived.
function archivedFigure(count: number): Html {
	return count === 0 ? html`` : statusFigure("archived", count);
}
