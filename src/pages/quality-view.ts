import type { ProjectIdentity } from "./activity-head.ts";
import { agentsSection } from "./agents-section.ts";
import { DefectsSection } from "./defects-section.ts";
import { FaultsByItemSection } from "./faults-by-item-section.ts";
import { faultsCaughtSection } from "./faults-caught-section.ts";
import { findersSection } from "./finders-section.ts";
import { type Html, html } from "./html.ts";
import { controlledHead } from "./location-head.ts";
import { framedPage } from "./page-frame.ts";
import { qualityFigures } from "./quality-figures.ts";
import { qualityLines } from "./quality-lines.ts";
import { type Period, periodSwitch } from "./quality-period.ts";
import type { RetrospectivePeriodAnswer } from "./retrospective-periods-answer.ts";
import type { RetrospectivesAnswer } from "./retrospectives-answer.ts";
import { RetrospectivesSection } from "./retrospectives-section.ts";
import { sortingScript } from "./sorting-script.ts";
import { TimeText } from "./time-text.ts";
import type { TotalsAnswer } from "./totals-answer.ts";
import { TrendsSection } from "./trends-section.ts";
import { workKindSection } from "./work-kind-section.ts";

// What the page is of: a project, the period shown and its answer, and the
// reading of its retrospectives and the work after each, which are over
// everything.
export type QualityPage = {
	readonly project: ProjectIdentity;
	readonly period: Period;
	readonly answer: TotalsAnswer;
	readonly retrospectives: RetrospectivesAnswer;
	readonly periods: readonly RetrospectivePeriodAnswer[];
};

// The Quality page: the cost, time and defects of one project over one
// period, as of when it was loaded, made from what its totals address
// answers.
export class QualityView {
	readonly #project: ProjectIdentity;
	readonly #period: Period;
	readonly #answer: TotalsAnswer;
	readonly #retrospectives: RetrospectivesAnswer;
	readonly #periods: readonly RetrospectivePeriodAnswer[];
	readonly #timeZone: string;
	readonly #times: TimeText;

	constructor(
		{ project, period, answer, retrospectives, periods }: QualityPage,
		timeZone: string,
	) {
		this.#project = project;
		this.#period = period;
		this.#answer = answer;
		this.#retrospectives = retrospectives;
		this.#periods = periods;
		this.#timeZone = timeZone;
		this.#times = new TimeText(timeZone, answer.to);
	}

	render(): Html {
		return framedPage({
			title: `${this.#project.key} Quality`,
			main: this.#main(),
			beforeMain: sortingScript(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const answer = this.#answer;
		const faultsByItem = new FaultsByItemSection(
			this.#project.key,
			this.#times,
		);
		const retrospectives = new RetrospectivesSection(
			this.#project.key,
			this.#times,
		);
		const defects = new DefectsSection(this.#project.key, this.#times);
		return html`<div class="quality">
${this.#head()}
${qualityFigures(answer)}
${qualityLines(answer)}
${workKindSection(answer.rows)}
${agentsSection(answer.agents)}
${faultsCaughtSection(answer.faultsBy)}
${findersSection(answer.finders)}
${faultsByItem.render(answer.faultsByItem)}
${retrospectives.render(this.#retrospectives, this.#periods)}
${defects.render(answer.defects)}
${new TrendsSection(this.#timeZone).render(answer.weeks)}
</div>`;
	}

	// The head with the project, its key and when the page was loaded, then the
	// line Quality with the periods: the one shown is lit, and a period with a
	// start says when it starts.
	#head(): Html {
		const { to, from } = this.#answer;
		const since =
			from === undefined
				? html``
				: html`<span class="muted">Since <span class="time">${this.#times.clockTime(from)}</span></span>`;
		const head = controlledHead(this.#times, {
			project: this.#project,
			asOf: to,
			marked: "quality",
			control: html`<span class="where">Quality</span>`,
		});
		return html`${head}
<div class="quality-sub"><h2>Quality</h2><div class="period-side">${since}${periodSwitch(this.#project.key, this.#period)}</div></div>`;
	}
}
