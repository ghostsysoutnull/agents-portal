import { type Html, html } from "./html.ts";
import { type ContextAnswer, contextPill } from "./session-context-pill.ts";
import type { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";

// What a session's lane and card show of when the human last spoke to it and
// of its context. Every place stays, empty, with no data, so that the lanes'
// columns line up.
export class SessionHumanAndContext {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	laneYou(humanSpokeAt: string | undefined): Html {
		if (humanSpokeAt === undefined) {
			return html`<span class="tl-you"></span>`;
		}
		const title = `You last typed to this session, or answered a question of it, at ${this.#times.timeOfDay(humanSpokeAt)}.`;
		return html`<span class="tl-you" title="${title}"><span class="you">you <b>${this.#times.elapsedSince(humanSpokeAt)} ago</b></span></span>`;
	}

	laneContext(context: ContextAnswer | undefined): Html {
		const pill = context === undefined ? html`` : contextPill(context);
		return html`<span class="tl-ctx">${pill}</span>`;
	}

	cardYou(humanSpokeAt: string | undefined): Html {
		const label = html`<span class="muted">You last spoke</span>`;
		if (humanSpokeAt === undefined) {
			return html`<span>${label} <b class="muted">no data</b></span>`;
		}
		return html`<span>${label} <span class="you"><b>${this.#times.ago(humanSpokeAt)}</b></span></span>`;
	}

	cardContext(context: ContextAnswer | undefined): Html {
		const label = html`<span class="muted">Context</span>`;
		if (context === undefined) {
			return html`<span>${label} <b class="muted">no data</b></span>`;
		}
		const pill =
			context.share === undefined ? html`` : html` ${contextPill(context)}`;
		const tokens =
			context.tokens === undefined
				? html``
				: html` <b>${countText(context.tokens)}</b> <span class="muted">tokens</span>`;
		return html`<span>${label}${pill}${tokens}</span>`;
	}
}
