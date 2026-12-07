import { lengthText } from "../length-text.ts";
import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { cell, numberCell } from "./quality-cells.ts";
import { type Column, row, subHead, tableOf } from "./quality-table.ts";
import { nounText } from "./quality-text.ts";
import { timeValue } from "./sort-value.ts";
import { tokenCountOf } from "./token-count.ts";
import { countText } from "./tokens-figure.ts";
import type { WeekAnswer } from "./totals-answer.ts";
import { type BarKind, type ChartPlan, WeekChart } from "./week-chart.ts";

const TOKENS: ChartPlan = {
	heading: "Tokens",
	kinds: [
		{
			figureOf: tokenCountOf,
			sayFigure: (figure) => `${countText(figure)} tokens`,
		},
	],
	legend: [],
	sayScale: (tallest) => `The tallest bar is ${countText(tallest)} tokens.`,
};

const TIME: ChartPlan = {
	heading: "Time",
	kinds: [
		lengthKind("working", (week) => week.workingMs),
		lengthKind("waiting", (week) => week.waitingMs),
	],
	legend: ["working", "waiting"],
	sayScale: (tallest) => `The tallest bar is ${lengthText(tallest)}.`,
};

const DEFECTS_AND_FAULTS: ChartPlan = {
	heading: "Defects and faults",
	kinds: [
		countKind("defect found", "defects found", (week) => week.defectsFound),
		countKind("fault caught", "faults caught", (week) => week.faultsCaught),
	],
	legend: ["defects found", "faults caught"],
	sayScale: (tallest) => `The tallest bar is ${countText(tallest)}.`,
};

const WEEK_COLUMNS: readonly Column[] = [
	{ name: "Week of" },
	{ name: "Tokens", isNumber: true },
	{ name: "Money (estimate)", isNumber: true },
	{ name: "Working time", isNumber: true },
	{ name: "Waiting", isNumber: true },
	{ name: "Defects found", isNumber: true },
	{ name: "Faults caught", isNumber: true },
];

// The panel of the three charts side by side and the table of the weeks, in
// the page's time zone.
export class TrendsSection {
	readonly #timeZone: string;

	constructor(timeZone: string) {
		this.#timeZone = timeZone;
	}

	render(weeks: readonly WeekAnswer[]): Html {
		const dated = weeks.map((week) => ({ date: this.#dateOf(week), week }));
		const charts = [TOKENS, TIME, DEFECTS_AND_FAULTS].map((plan) =>
			new WeekChart(plan, dated).render(),
		);
		const table = tableOf(
			WEEK_COLUMNS,
			dated.map(({ date, week }) => weekRow(date, week)),
		);
		return panel(
			html`Trends`,
			html`<div class="chart-grid">${charts}</div>${subHead("Each week")}
${table}`,
		);
	}

	// The week's Monday, in the page's time zone.
	#dateOf({ startsAt }: WeekAnswer): string {
		return Temporal.Instant.from(startsAt)
			.toZonedDateTimeISO(this.#timeZone)
			.toPlainDate()
			.toString();
	}
}

function lengthKind(
	word: string,
	figureOf: (week: WeekAnswer) => number,
): BarKind {
	return {
		figureOf,
		sayFigure: (figure) => `${lengthText(figure)} ${word}`,
	};
}

function countKind(
	one: string,
	many: string,
	figureOf: (week: WeekAnswer) => number,
): BarKind {
	return {
		figureOf,
		sayFigure: (figure) =>
			`${countText(figure)} ${nounText(figure, one, many)}`,
	};
}

function weekRow(date: string, week: WeekAnswer): Html {
	return row([
		cell(date, timeValue(week.startsAt)),
		numberCell(countText(tokenCountOf(week)), tokenCountOf(week)),
		numberCell(moneyText(week.costUsd), week.costUsd),
		numberCell(lengthText(week.workingMs), week.workingMs),
		numberCell(lengthText(week.waitingMs), week.waitingMs),
		numberCell(countText(week.defectsFound), week.defectsFound),
		numberCell(countText(week.faultsCaught), week.faultsCaught),
	]);
}
