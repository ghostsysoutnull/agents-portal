import { activityAndQualityLinks } from "./activity-and-quality-links.ts";
import { projectProgressCell } from "./group-progress.ts";
import { type Html, html } from "./html.ts";
import { progressFigures } from "./marks.ts";
import { activityPath, projectPath } from "./project-paths.ts";
import { sessionLink } from "./session-link.ts";
import type { ProjectStandingAnswer } from "./standings-answer.ts";
import type { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";

// A project's row on the Projects page: its name and links, its work items
// counted, how far they are done, its open defects, its live sessions and its
// last handoff.
export class ProjectRow {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(standing: ProjectStandingAnswer): Html {
		const { key, counts } = standing;
		return html`<tr><td>${projectCell(standing)}</td>
<td><div class="figures mini">${progressFigures(counts)}</div></td><td class="progress">${projectProgressCell(counts)}</td><td class="number">${openDefectsText(standing.openDefects)}</td><td class="number">${liveSessionsText(key, standing.liveSessions)}</td><td class="time">${this.#lastHandoffText(standing)}</td></tr>
`;
	}

	// When it was, as the Project page writes a last sign of life.
	#lastHandoffText({ key, lastHandoff }: ProjectStandingAnswer): Html {
		if (lastHandoff === undefined) {
			return html`<span class="muted">no handoff yet</span>`;
		}
		const { session, sessionName, at } = lastHandoff;
		const written = { number: session, name: sessionName };
		return html`${sessionLink(key, written)}, ${this.#times.clockTime(at)}, ${this.#times.ago(at)}`;
	}
}

function projectCell({ key, name }: ProjectStandingAnswer): Html {
	return html`<a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span><div class="small">${activityAndQualityLinks(key)}</div>`;
}

function openDefectsText(count: number): Html {
	return count === 0
		? html`<span class="muted">0</span>`
		: html`<span class="red">${countText(count)}</span>`;
}

// Linked to the Activity page, which shows them.
function liveSessionsText(project: string, count: number): Html {
	return count === 0
		? html`<span class="muted">none</span>`
		: html`<a href="${activityPath(project)}"><span class="green">${countText(count)}</span></a>`;
}
