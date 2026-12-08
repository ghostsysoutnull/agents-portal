import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import {
	FULL_WIDTH,
	percentText,
	type TimelineScale,
} from "./timeline-scale.ts";

const HALF_MINUTE = 30;
const MINUTE = 60;
const FIVE_MINUTES = 300;

// The windows that have a clock time at every half minute, and at every
// minute; the longer one has one at every 5 minutes.
const LONGEST_WINDOW_WITH_HALF_MINUTES = 2;
const LONGEST_WINDOW_WITH_MINUTES = 10;

// The windows whose clock times carry their seconds.
const LONGEST_WINDOW_WITH_SECONDS = LONGEST_WINDOW_WITH_HALF_MINUTES;

// A time this close to an edge, as a share of the width, is left out, so
// that it does not run off the panel as it drifts.
const EDGE_SHARE = 4;
const MINUTES_END = "HH:MM".length;

// The clock times above the lanes and the thin lines that run down through
// every row at each of them.
export class TimelineAxis {
	readonly #times: TimeText;
	readonly #scale: TimelineScale;
	readonly #minutes: number;
	readonly #ticks: readonly number[];

	constructor(times: TimeText, scale: TimelineScale, minutes: number) {
		this.#times = times;
		this.#scale = scale;
		this.#minutes = minutes;
		this.#ticks = scale.ticksEvery(secondsBetweenTimes(minutes));
	}

	tickLines(): Html {
		return html`${this.#ticks.map((tick) => html`<i class="tl-tick" style="left:${percentText(this.#scale.placeOfMs(tick))}"></i>`)}`;
	}

	render(): Html {
		const shown = this.#ticks.filter((tick) => {
			const place = this.#scale.placeOfMs(tick);
			return place > EDGE_SHARE && place < FULL_WIDTH - EDGE_SHARE;
		});
		return html`<div class="tl-row tl-axis"><div class="tl-label"></div><div class="tl-plot"><div class="tl-drift">${shown.map((tick) => this.#time(tick))}</div></div><div class="tl-last muted">Last report</div></div>`;
	}

	#time(tick: number): Html {
		const place = percentText(this.#scale.placeOfMs(tick));
		return html`<span class="tl-time" style="left:${place}">${this.#clockText(tick)}</span>`;
	}

	#clockText(tick: number): string {
		const clock = this.#times.timeOfDay(
			Temporal.Instant.fromEpochMilliseconds(tick).toString(),
		);
		return this.#minutes <= LONGEST_WINDOW_WITH_SECONDS
			? clock
			: clock.slice(0, MINUTES_END);
	}
}

function secondsBetweenTimes(minutes: number): number {
	if (minutes <= LONGEST_WINDOW_WITH_HALF_MINUTES) {
		return HALF_MINUTE;
	}
	return minutes <= LONGEST_WINDOW_WITH_MINUTES ? MINUTE : FIVE_MINUTES;
}
