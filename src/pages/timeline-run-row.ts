import { type Html, html } from "./html.ts";
import { whoColour, whoMark } from "./marks.ts";
import { runName } from "./run-name.ts";
import type {
	TimelineRunAnswer,
	TimelineStepAnswer,
} from "./timeline-answer.ts";
import { NEW_MS, type TimelineGround } from "./timeline-ground.ts";
import { modelText } from "./timeline-model-text.ts";
import { isReporting } from "./timeline-reporting.ts";
import { requestsText } from "./timeline-requests-text.ts";
import { FULL_WIDTH, percentText } from "./timeline-scale.ts";
import { countText } from "./tokens-figure.ts";

// A running run's bar goes on this far past the right edge, so that the
// drift of the panel opens no gap.
const BAR_OVERHANG_MS = 20_000;

// The share of the window, from its right edge, over which dashes flow.
const FLOW_SHARE = 40;

const SOME_OUTPUT = 500;
const MUCH_OUTPUT = 2_000;
const NONE_OPACITY = 0.45;
const LITTLE_OPACITY = 0.65;
const SOME_OPACITY = 0.85;
const MUCH_OPACITY = 1;

const LEFT_EDGE = 0;

const REPORTED = "It reported in the last 15 seconds.";
const NOT_REPORTED = "Running, with no report in the last 15 seconds.";

// A row of a session's lane: one run, its bar, a cell for each step in which
// it reported, and how it stands.
export class TimelineRunRow {
	readonly #ground: TimelineGround;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
	}

	render(run: TimelineRunAnswer): Html {
		const name = runName(run);
		const colour = whoColour(name);
		const isFinished = run.finishedAt !== undefined;
		const reports = isReporting(run, this.#ground.scale);
		const bar = this.#bar(run, reports);
		const cells = run.steps.map((step) => this.#cell(step));
		return html`<div class="tl-row tl-run"><div class="tl-label">${whoMark(name)}</div><div class="tl-plot ${colour}"><div class="tl-drift">${this.#ground.tickLines}${bar}${cells}</div>${isFinished ? html`` : headOf(reports)}${this.#modelText(run)}</div><div class="tl-last">${this.#last(run)}</div></div>`;
	}

	#modelText(run: TimelineRunAnswer): Html {
		return this.#ground.modelsHidden
			? html``
			: modelText(run, this.#ground.scale.asOfMs);
	}

	#bar(run: TimelineRunAnswer, reports: boolean): Html {
		const { scale } = this.#ground;
		const left = Math.max(scale.placeOf(run.startedAt), LEFT_EDGE);
		const right =
			run.finishedAt === undefined
				? FULL_WIDTH + scale.shareOfMs(BAR_OVERHANG_MS)
				: scale.placeOf(run.finishedAt);
		const bar = html`<i class="tl-bar" style="left:${percentText(left)};width:${percentText(right - left)}"></i>`;
		if (!reports) {
			return bar;
		}
		const flowLeft = Math.max(left, FULL_WIDTH - FLOW_SHARE);
		return html`${bar}<i class="tl-flow" style="left:${percentText(flowLeft)};width:${percentText(right - flowLeft)}"></i>`;
	}

	#cell(step: TimelineStepAnswer): Html {
		const { scale, stepMs } = this.#ground;
		const isNew = scale.ageMs(step.recordedAt) <= NEW_MS;
		const classes = isNew ? "tl-cell tl-new" : "tl-cell";
		return html`<i class="${classes}" style="left:${percentText(scale.placeOf(step.at))};width:${percentText(scale.shareOfMs(stepMs))};opacity:${opacityOf(step.outputTokens)}" title="${this.#cellText(step)}"></i>`;
	}

	// Its time, the model requests and the tools, those it has.
	#cellText({ at, requests, outputTokens, tools }: TimelineStepAnswer): string {
		const requestText = `${requestsText(requests)}, ${countText(outputTokens)} output tokens`;
		return [
			this.#ground.times.timeOfDay(at),
			requests > 0 ? requestText : undefined,
			tools.length > 0 ? tools.join(", ") : undefined,
		]
			.filter((part) => part !== undefined)
			.join(" · ");
	}

	#last({ lastReportAt, finishedAt }: TimelineRunAnswer): Html | string {
		const { times } = this.#ground;
		if (lastReportAt === undefined) {
			return html`<span class="muted">no data</span>`;
		}
		return finishedAt === undefined
			? times.ago(lastReportAt)
			: html`<span class="muted">finished ${times.timeOfDay(finishedAt)}</span>`;
	}
}

// The four levels of a cell, from no output to much.
function opacityOf(outputTokens: number): number {
	if (outputTokens === 0) {
		return NONE_OPACITY;
	}
	if (outputTokens < SOME_OUTPUT) {
		return LITTLE_OPACITY;
	}
	return outputTokens < MUCH_OUTPUT ? SOME_OPACITY : MUCH_OPACITY;
}

function headOf(reports: boolean): Html {
	return reports
		? html`<i class="tl-head tl-reporting" title="${REPORTED}"></i>`
		: html`<i class="tl-head" title="${NOT_REPORTED}"></i>`;
}
