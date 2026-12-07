import { type Html, html } from "./html.ts";
import { percentOf } from "./percent.ts";
import { subHead } from "./quality-table.ts";
import type { WeekAnswer } from "./totals-answer.ts";

// One kind of bar: its figure for a week, and what the bar says under the
// pointer.
export type BarKind = {
	readonly figureOf: (week: WeekAnswer) => number;
	readonly sayFigure: (figure: number) => string;
};

export type ChartPlan = {
	readonly heading: string;
	// The first kind is blue and the second orange.
	readonly kinds: readonly BarKind[];
	// The word of each kind, for a chart of two kinds. One kind needs none.
	readonly legend: readonly string[];
	readonly sayScale: (tallest: number) => string;
};

// A week with its date: the Monday, in the page's time zone.
export type DatedWeek = {
	readonly date: string;
	readonly week: WeekAnswer;
};

const TENTH_OF_A_PERCENT = 1;
const SMALLEST_HEIGHT = 1;

// One chart of the weeks, the oldest at the left: for each week one bar of
// each kind, standing on one baseline. The tallest bar of all the kinds is
// the full height.
export class WeekChart {
	readonly #plan: ChartPlan;
	readonly #weeks: readonly DatedWeek[];
	readonly #tallest: number;

	constructor(plan: ChartPlan, weeks: readonly DatedWeek[]) {
		this.#plan = plan;
		this.#weeks = weeks;
		this.#tallest = Math.max(
			...weeks.flatMap(({ week }) =>
				plan.kinds.map((kind) => kind.figureOf(week)),
			),
		);
	}

	render(): Html {
		const { heading } = this.#plan;
		if (this.#tallest === 0) {
			return html`<section class="chart chart-card">
${subHead(heading)}
<p class="muted">Nothing in this period.</p>
</section>`;
		}
		return html`<section class="chart chart-card">
${subHead(heading)}
<p class="muted">${this.#plan.sayScale(this.#tallest)}</p>
${this.#legend()}<div class="chart-scroll"><div class="chart-weeks">${this.#weeks.map((dated) => this.#place(dated))}</div></div>
</section>`;
	}

	#legend(): Html {
		const { legend } = this.#plan;
		if (legend.length === 0) {
			return html``;
		}
		const entries = legend.map(
			(word, index) =>
				html`<span class="legend-entry"><span class="swatch ${barColour(index)}"></span> ${word}</span>`,
		);
		return html`<p class="legend">${entries}</p>
`;
	}

	#place({ date, week }: DatedWeek): Html {
		const bars = this.#plan.kinds.map((kind, index) =>
			this.#bar(kind, barColour(index), { date, week }),
		);
		return html`<div class="chart-week"><div class="chart-bars">${bars}</div><div class="chart-date muted">${date}</div></div>`;
	}

	#bar(kind: BarKind, colour: string, { date, week }: DatedWeek): Html {
		const figure = kind.figureOf(week);
		const says = `Week of ${date}: ${kind.sayFigure(figure)}`;
		return html`<span class="chart-bar ${colour}" style="height: ${this.#heightOf(figure)}%" title="${says}"></span>`;
	}

	// In percent, to a tenth. A figure of 0 has no height, and any other shows.
	#heightOf(figure: number): number {
		if (figure === 0) {
			return 0;
		}
		const height = percentOf(figure, this.#tallest, TENTH_OF_A_PERCENT);
		return Math.max(height, SMALLEST_HEIGHT);
	}
}

// The first kind is blue and the second orange.
function barColour(index: number): string {
	return index === 0 ? "chart-first" : "chart-second";
}
