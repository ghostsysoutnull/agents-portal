import { type Html, html } from "./html.ts";
import { activityPagePath } from "./project-paths.ts";
import { TIMELINE_MINUTES, type TimelineChoice } from "./timeline-choice.ts";

// The switch for the window and the switch for the models. The one that holds
// is lit and no link; each other one links to the page with that choice, and
// keeps what the other switch holds.
export function timelineSwitches(
	project: string,
	chosen: TimelineChoice,
): Html {
	const windows = TIMELINE_MINUTES.map((minutes) =>
		minutes === chosen.minutes
			? html`<strong>${minutes} min</strong>`
			: html`<a href="${activityPagePath(project, { ...chosen, minutes })}">${minutes} min</a>`,
	);
	const models = [
		{ word: "shown", modelsHidden: false },
		{ word: "hidden", modelsHidden: true },
	].map(({ word, modelsHidden }) =>
		modelsHidden === chosen.modelsHidden
			? html`<strong>${word}</strong>`
			: html`<a href="${activityPagePath(project, { ...chosen, modelsHidden })}">${word}</a>`,
	);
	return html`<div class="tl-top"><span>The last<span class="tl-windows">${windows}</span><span class="tl-switch">Models<span class="tl-windows">${models}</span></span></span></div>`;
}
