import { agentsSection } from "./agents-section.ts";
import { DefectsSection } from "./defects-section.ts";
import { FaultsByItemSection } from "./faults-by-item-section.ts";
import { faultsCaughtSection } from "./faults-caught-section.ts";
import { findersSection } from "./finders-section.ts";
import { asOfLine, projectLink } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { qualityFigures } from "./quality-figures.ts";
import { qualityLines } from "./quality-lines.ts";
import { type Period, periodLinks } from "./quality-period.ts";
import type { RetrospectivesAnswer } from "./retrospectives-answer.ts";
import { RetrospectivesSection } from "./retrospectives-section.ts";
import { TimeText } from "./time-text.ts";
import type { TotalsAnswer } from "./totals-answer.ts";
import { TrendsSection } from "./trends-section.ts";
import { workKindSection } from "./work-kind-section.ts";

// What the page is of: a project, the period shown and its answer, and the
// reading of its retrospectives, which is over everything.
export type QualityPage = {
	readonly project: string;
	readonly period: Period;
	readonly answer: TotalsAnswer;
	readonly retrospectives: RetrospectivesAnswer;
};

// The Quality page: the cost, time and defects of one project over one
// period, as of when it was loaded, made from what its totals address
// answers.
export class QualityView {
	readonly #project: string;
	readonly #period: Period;
	readonly #answer: TotalsAnswer;
	readonly #retrospectives: RetrospectivesAnswer;
	readonly #timeZone: string;
	readonly #times: TimeText;

	constructor(
		{ project, period, answer, retrospectives }: QualityPage,
		timeZone: string,
	) {
		this.#project = project;
		this.#period = period;
		this.#answer = answer;
		this.#retrospectives = retrospectives;
		this.#timeZone = timeZone;
		this.#times = new TimeText(timeZone, answer.to);
	}

	render(): Html {
		return framedPage({
			title: `${this.#project} Quality`,
			main: this.#main(),
		});
	}

	#main(): Html {
		const answer = this.#answer;
		const faultsByItem = new FaultsByItemSection(this.#project, this.#times);
		const retrospectives = new RetrospectivesSection(
			this.#project,
			this.#times,
		);
		const defects = new DefectsSection(this.#project, this.#times);
		return html`<div class="quality">
${this.#head()}
${qualityFigures(answer)}
${qualityLines(answer)}
${workKindSection(answer.rows)}
${agentsSection(answer.agents)}
${faultsCaughtSection(answer.faultsBy)}
${findersSection(answer.finders)}
${faultsByItem.render(answer.faultsByItem)}
${retrospectives.render(this.#retrospectives)}
${defects.render(answer.defects)}
${new TrendsSection(this.#timeZone).render(answer.weeks)}
</div>`;
	}

	// The project, the heading, when it was loaded, and the periods: the one
	// shown is plain, and a period with a start says when it starts.
	#head(): Html {
		const { to, from } = this.#answer;
		const since =
			from === undefined
				? html``
				: html` <span class="muted">Since <span class="time">${this.#times.clockTime(from)}</span></span>`;
		return html`<p class="crumbs">${projectLink(this.#project)}</p>
<h1>Quality</h1>
${asOfLine(this.#times, to)}
<p class="periods">${periodLinks(this.#project, this.#period)}${since}</p>`;
	}
}
