import type { WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { sessionLink } from "./session-link.ts";
import type { TimelineSessionAnswer } from "./timeline-answer.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { HappenedRow } from "./timeline-happened-row.ts";
import { isReporting } from "./timeline-reporting.ts";
import { TimelineRunRow } from "./timeline-run-row.ts";
import { workItemLink } from "./work-item-link.ts";

const SESSION_REPORTED = "A run of it reported in the last 15 seconds.";
const SESSION_NOT_REPORTED = "No run of it reported in the last 15 seconds.";

// A live session on the timeline: who it is and what it holds, what it did,
// and a row for each of its runs.
export class TimelineLane {
	readonly #ground: TimelineGround;
	readonly #happenedRow: HappenedRow;
	readonly #runRow: TimelineRunRow;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
		this.#happenedRow = new HappenedRow(ground);
		this.#runRow = new TimelineRunRow(ground);
	}

	render(lane: TimelineSessionAnswer): Html {
		const quiet = lane.item === undefined ? " tl-quiet" : "";
		return html`<div class="tl-lane${quiet}">
${this.#head(lane)}
${this.#happenedRow.render(lane.happened)}
${lane.runs.map(
	(run) => html`${this.#runRow.render(run)}
`,
)}</div>`;
	}

	#head({ session, item, heldSince, runs }: TimelineSessionAnswer): Html {
		const { project, scale, times } = this.#ground;
		const reports = runs.some((run) => isReporting(run, scale));
		const pulse = reports
			? html`<span class="tl-pulse tl-reporting" title="${SESSION_REPORTED}"></span>`
			: html`<span class="tl-pulse" title="${SESSION_NOT_REPORTED}"></span>`;
		const name = sessionLink(
			project,
			session.number,
			`Session ${session.number}`,
		);
		if (item === undefined || heldSince === undefined) {
			return html`<div class="tl-who">${pulse}<strong>${name}</strong> <span class="muted">holds nothing</span></div>`;
		}
		return html`<div class="tl-who">${pulse}<strong>${name}</strong> ${this.#holds(item)}<span class="tl-held muted">held for ${times.elapsedSince(heldSince)}</span></div>`;
	}

	#holds({ id, kind, title }: WorkItemAnswer): Html {
		return html`${workItemLink(this.#ground.project, id)} ${kindMark(kind)} <span class="tl-title">${title}</span>`;
	}
}
