import { type Html, html } from "./html.ts";
import type {
	TimelineModelAnswer,
	TimelineRunAnswer,
} from "./timeline-answer.ts";
import { requestsText } from "./timeline-requests-text.ts";
import { MILLISECONDS_PER_SECOND } from "./timeline-scale.ts";

// The text goes from the lane's left end to its right end and back, this many
// seconds each way.
const SWAY_SECONDS = 14;
const LEADING_WORD = "claude-";

// The line of a run's models and efforts, the one with the most requests
// first, with the pointer's words for each one's requests. A run that made no
// model request has none.
//
// The page is made anew every 5 seconds, so the text starts where the clock
// of the answer says it is by now: its delay is counted from `asOf`, and it
// does not jump back to the left.
export function modelText(run: TimelineRunAnswer, asOfMs: number): Html {
	const { models, finishedAt } = run;
	const [first, ...others] = models.map(nameOf);
	if (first === undefined) {
		return html``;
	}
	const words = html`${first}${others.map((name) => html`<span class="tl-also"> + ${name}</span>`)}`;
	const pointer = models
		.map((model) => `${nameOf(model)}: ${requestsText(model.requests)}`)
		.join(", ");
	if (finishedAt !== undefined) {
		return html`<span class="tl-model tl-over" title="${pointer}">${words}</span>`;
	}
	const gone =
		(asOfMs % (2 * SWAY_SECONDS * MILLISECONDS_PER_SECOND)) /
		MILLISECONDS_PER_SECOND;
	return html`<span class="tl-model" style="--tl-sway:${SWAY_SECONDS}s;animation-delay:-${gone.toFixed(2)}s" title="${pointer}">${words}</span>`;
}

// Such as "sonnet-5-5 · medium": the name without its leading "claude-".
function nameOf({ model, effort }: TimelineModelAnswer): string {
	const name = model.startsWith(LEADING_WORD)
		? model.slice(LEADING_WORD.length)
		: model;
	return effort === undefined ? name : `${name} · ${effort}`;
}
