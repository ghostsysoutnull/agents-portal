import { clockHtml } from "./clock-html.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";

// The lines of a page that updates itself, in its head: when the page was
// last updated, or since when the portal has not answered.
export class FreshnessLines {
	readonly #times: TimeText;
	readonly #interval: Temporal.Duration;

	constructor(times: TimeText, interval: Temporal.Duration) {
		this.#times = times;
		this.#interval = interval;
	}

	render(asOf: string): Html {
		return html`${this.#liveLine(asOf)}
${this.#notAnsweringLine()}`;
	}

	#liveLine(asOf: string): Html {
		const seconds = this.#interval.total("seconds");
		return html`<div class="freshness live" title="The page updates itself every ${seconds} seconds."><span class="dot"></span> <span class="word">Live</span> ${clockHtml(this.#times.clockTime(asOf), "time")}</div>`;
	}

	// Hidden until the script of selfUpdate() finds the portal not answering,
	// and gives it the time of the last update it got.
	#notAnsweringLine(): Html {
		const seconds = this.#interval.total("seconds");
		return html`<div class="freshness down" title="The page keeps asking every ${seconds} seconds." hidden><span class="dot"></span> The portal has not answered since <span class="clock"></span>, showing what it last got</div>`;
	}
}
