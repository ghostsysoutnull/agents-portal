import { writeSession } from "../session-text.ts";
import { type Html, html } from "./html.ts";
import type { ClaimAnswer, ItemAnswer } from "./item-answer.ts";
import { findFinish } from "./item-finish.ts";
import { PERCENT, percentOf } from "./percent.ts";
import type { TimeText } from "./time-text.ts";

const DECIMALS = 2;
// A claim narrower than this could not be seen.
const NARROWEST_WIDTH = 0.5;

// Where a stretch of the bar starts and how long it is, in milliseconds.
type Stretch = { readonly startMs: number; readonly lengthMs: number };

// The claims along the work item's life, from its creation to its finish, or
// to the time of the answer while it is not finished. It is for the eye only:
// the table of claims says the same to a screen reader.
export class ClaimsBar {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(
		answer: Pick<ItemAnswer, "asOf" | "item" | "history" | "claims">,
	): Html {
		const created = answer.history[0]?.at ?? answer.asOf;
		const finish = findFinish(answer);
		const end = finish?.at ?? answer.asOf;
		const bar = stretchBetween(created, end);
		if (bar.lengthMs <= 0) {
			return html``;
		}
		const endWord = finish === undefined ? "now" : "finished";
		return html`<div class="timeline" aria-hidden="true">
${answer.claims.map((claim) => heldStretch(claim, bar, answer.asOf))}</div>
<p class="muted scale"><span><span class="time">${this.#times.clockTime(created)}</span> created</span><span>${endWord} <span class="time">${this.#times.clockTime(end)}</span></span></p>
`;
	}
}

// A claim still held runs to the time of the answer. Its start and its width
// are parts of the bar, and it is widened to be seen and moved back to stay
// on the bar.
function heldStretch(claim: ClaimAnswer, bar: Stretch, asOf: string): Html {
	const held = stretchBetween(claim.beganAt, claim.endedAt ?? asOf);
	const width = Math.max(
		percentOf(held.lengthMs, bar.lengthMs, DECIMALS),
		NARROWEST_WIDTH,
	);
	const left = Math.min(
		percentOf(held.startMs - bar.startMs, bar.lengthMs, DECIMALS),
		PERCENT - width,
	);
	const style = `left:${left.toFixed(DECIMALS)}%;width:${width.toFixed(DECIMALS)}%`;
	return html`<span class="held" style="${style}" title="${writeSession(claim.session, claim.sessionName)}"></span>
`;
}

function stretchBetween(from: string, to: string): Stretch {
	const startMs = Temporal.Instant.from(from).epochMilliseconds;
	return {
		startMs,
		lengthMs: Temporal.Instant.from(to).epochMilliseconds - startMs,
	};
}
