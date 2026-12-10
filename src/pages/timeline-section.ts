import { type Html, html } from "./html.ts";
import { TimeText } from "./time-text.ts";
import type {
	TimelineAnswer,
	TimelineSessionAnswer,
} from "./timeline-answer.ts";
import { TimelineAxis } from "./timeline-axis.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { TimelineLane } from "./timeline-lane.ts";
import { timelineLegend } from "./timeline-legend.ts";
import {
	MILLISECONDS_PER_SECOND,
	percentText,
	TimelineScale,
} from "./timeline-scale.ts";
import { spendingNow } from "./timeline-spending-now.ts";
import { SpendingRow } from "./timeline-spending-row.ts";
import { timelineSwitches } from "./timeline-switch.ts";

const STEP_DIGITS = 4;

// The section "Timeline" of the Activity page: a lane for each live session
// over the last minutes. Everything in it is counted from the `asOf` and the
// `from` of the answer, never from the clock.
export class TimelineSection {
	readonly #project: string;
	readonly #timeZone: string;

	constructor(project: string, timeZone: string) {
		this.#project = project;
		this.#timeZone = timeZone;
	}

	render(answer: TimelineAnswer, chosen: TimelineChoice): Html {
		const heading = html`Timeline <span class="count">${countText(answer.sessions)}</span>`;
		if (answer.sessions.length === 0) {
			return sectionOf(heading, html`<p class="muted">No session is live.</p>`);
		}
		const { body, step } = this.#lanes(answer, chosen);
		return sectionOf(heading, body, step);
	}

	#lanes(
		answer: TimelineAnswer,
		chosen: TimelineChoice,
	): { body: Html; step: string } {
		const times = new TimeText(this.#timeZone, answer.asOf);
		const scale = new TimelineScale(answer.from, answer.asOf);
		const axis = new TimelineAxis(times, scale, answer.minutes);
		const stepMs = answer.stepSeconds * MILLISECONDS_PER_SECOND;
		const ground: TimelineGround = {
			project: this.#project,
			times,
			scale,
			stepMs,
			modelsHidden: chosen.modelsHidden,
			tickLines: axis.tickLines(),
		};
		const lane = new TimelineLane(ground);
		const body = html`<div class="tl-top">${timelineSwitches(this.#project, chosen)}${spendingNow(answer)}</div>
${axis.render()}
${new SpendingRow(ground).render(answer)}
${answer.sessions.map(
	(session) => html`${lane.render(session)}
`,
)}${timelineLegend()}`;
		return {
			body,
			step: percentText(scale.shareOfMs(stepMs), STEP_DIGITS),
		};
	}
}

// As the sample writes it: the panel's own markup, with the drift's step on
// the section when there are lanes.
function sectionOf(heading: Html, body: Html, step?: string): Html {
	const style = step === undefined ? html`` : html` style="--tl-step:${step}"`;
	return html`<section class="panel tl"${style}><h2>${heading}</h2><div class="panel-body">
${body}
</div></section>`;
}

// Such as "6 sessions live, 2 sub-agents running". A sub-agent is running
// while its run has no end.
function countText(sessions: readonly TimelineSessionAnswer[]): string {
	const running = sessions
		.flatMap(({ runs }) => runs)
		.filter(
			({ subAgentId, finishedAt }) =>
				subAgentId !== undefined && finishedAt === undefined,
		).length;
	const live = sessions.length;
	return `${live} ${live === 1 ? "session" : "sessions"} live, ${running} ${running === 1 ? "sub-agent" : "sub-agents"} running`;
}
