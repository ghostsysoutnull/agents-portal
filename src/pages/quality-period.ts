import { type Html, html } from "./html.ts";
import { totalsPath } from "./project-paths.ts";

// The periods of the Quality page: no days is everything.
export type Period = {
	readonly name: string;
	readonly days?: "7" | "30";
};

export const PERIODS: readonly Period[] = [
	{ name: "Last 7 days", days: "7" },
	{ name: "Last 30 days", days: "30" },
	{ name: "Everything" },
];

// Undefined for a `days` that is no period: an empty one too.
export function findPeriod(days: string | undefined): Period | undefined {
	return PERIODS.find((period) => period.days === days);
}

// The three periods on one line. The one shown, when there is one, is plain.
export function periodLinks(project: string, shown?: Period): Html {
	return html`${PERIODS.map((period) => periodItem(project, period, period === shown))}`;
}

function periodItem(project: string, period: Period, isShown: boolean): Html {
	return isShown
		? html`<span class="current">${period.name}</span>`
		: html`<a href="${totalsPath(project, period.days)}">${period.name}</a>`;
}
