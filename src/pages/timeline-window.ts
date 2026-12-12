import { type Html, html } from "./html.ts";
import { TimeText } from "./time-text.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import { TimelineAxis } from "./timeline-axis.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { timelinePanel } from "./timeline-panel.ts";
import {
	MILLISECONDS_PER_SECOND,
	percentText,
	TimelineScale,
} from "./timeline-scale.ts";
import { spendingNow } from "./timeline-spending-now.ts";
import { SpendingRow } from "./timeline-spending-row.ts";
import type { SpendingWords } from "./timeline-spending-text.ts";
import { type ChoicePathOf, timelineSwitches } from "./timeline-switch.ts";

const STEP_DIGITS = 4;

// Whose timeline a panel shows: where its switches lead, and the words of
// its spending.
export type TimelineOwner = {
	readonly pathOf: ChoicePathOf;
	readonly spendingWords: SpendingWords;
};

export type TimelineWindowSetup = {
	readonly chosen: TimelineChoice;
	readonly owner: TimelineOwner;
	readonly timeZone: string;
};

// The window of a panel "Timeline" laid on its width, with what stands above
// its lanes: the switches, the largest figure, the clock times and the row
// "spending". Everything in it is counted from the `asOf` and the `from` of
// the answer, never from the clock.
export class TimelineWindow {
	readonly #answer: TimelineAnswer;
	readonly #chosen: TimelineChoice;
	readonly #owner: TimelineOwner;
	readonly #axis: TimelineAxis;
	readonly #ground: TimelineGround;

	constructor(
		answer: TimelineAnswer,
		{ chosen, owner, timeZone }: TimelineWindowSetup,
	) {
		const times = new TimeText(timeZone, answer.asOf);
		const scale = new TimelineScale(answer.from, answer.asOf);
		this.#answer = answer;
		this.#chosen = chosen;
		this.#owner = owner;
		this.#axis = new TimelineAxis(times, scale, answer.minutes);
		this.#ground = {
			times,
			scale,
			stepMs: answer.stepSeconds * MILLISECONDS_PER_SECOND,
			modelsHidden: chosen.modelsHidden,
			tickLines: this.#axis.tickLines(),
		};
	}

	// What the lanes under the window are laid on.
	ground(): TimelineGround {
		return this.#ground;
	}

	// The panel with its heading, the window's own parts, and the lanes under
	// them.
	render(heading: Html, lanes: Html): Html {
		const { pathOf, spendingWords } = this.#owner;
		const spendingRow = new SpendingRow(this.#ground, spendingWords);
		const body = html`<div class="tl-top">${timelineSwitches(pathOf, this.#chosen)}${spendingNow(this.#answer, spendingWords)}</div>
${this.#axis.render()}
${spendingRow.render(this.#answer)}
${lanes}`;
		const { scale, stepMs } = this.#ground;
		const step = percentText(scale.shareOfMs(stepMs), STEP_DIGITS);
		return timelinePanel(heading, body, step);
	}
}
