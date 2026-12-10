import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import type {
	TimelineAnswer,
	TimelineProjectSpendingAnswer,
	TimelineSpendingAnswer,
} from "./timeline-answer.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { FULL_WIDTH } from "./timeline-scale.ts";
import { figureText } from "./timeline-spending-text.ts";
import {
	placeText,
	TRACE_HEIGHT,
	TraceLine,
	type TracePoint,
} from "./timeline-trace-line.ts";

// The top is never lower than this, so that a quiet stretch does not draw as
// a busy one, and is a little higher than the highest figure, for room above
// the line.
const LEAST_TOP_USD = 0.1;
const ROOM_ABOVE = 1.08;

// A moment with no entry in the trace counted no request.
const NOTHING: TimelineSpendingAnswer = {
	costUsd: 0,
	outputTokens: 0,
	requests: 0,
};

// The highest money of the trace and of now, the first entry counted when it
// stands left of the edge too.
export function highestCostOf({
	now,
	trace,
}: TimelineProjectSpendingAnswer): number {
	return Math.max(now.costUsd, ...trace.map(({ costUsd }) => costUsd));
}

// The line of the project's spending over the window: a point at the start of
// each step, and now at the right edge, from where it goes on level past the
// edge, as a running run's bar does, so that the drift opens no gap.
export class SpendingTrace {
	readonly #ground: TimelineGround;

	constructor(ground: TimelineGround) {
		this.#ground = ground;
	}

	render({ from, asOf, spending }: TimelineAnswer): Html {
		const points = this.#pointsOf(from, asOf, spending);
		const highest = highestCostOf(spending);
		const top = Math.max(highest, LEAST_TOP_USD) * ROOM_ABOVE;
		const line = new TraceLine(top, this.#ground.scale.pastRightEdge);
		const label = `Estimated money a minute over the panel's minutes, now ${moneyText(spending.now.costUsd)}, at most ${moneyText(highest)}`;
		return html`<svg class="sp-trace" viewBox="0 0 ${FULL_WIDTH} ${TRACE_HEIGHT}" preserveAspectRatio="none" role="img" aria-label="${label}"><polygon class="sp-area" points="${line.areaOf(points)}"/><polyline class="sp-line" points="${line.lineOf(points)}"/>${this.#hitsOf(points)}</svg>`;
	}

	// Each moment of the window before `asOf`, then now. A moment at `asOf`
	// itself is drawn once, as now.
	#pointsOf(
		from: string,
		asOf: string,
		{ now, trace }: TimelineProjectSpendingAnswer,
	): TracePoint[] {
		const figures = new Map(
			trace.map((entry) => [
				Temporal.Instant.from(entry.at).epochMilliseconds,
				entry,
			]),
		);
		const moments = this.#momentsBefore(from, asOf).map((moment) =>
			this.#pointOf(moment, figures.get(moment.epochMilliseconds) ?? NOTHING),
		);
		return [...moments, this.#pointOf(Temporal.Instant.from(asOf), now)];
	}

	// The start of each step from the one that holds `from`, up to `asOf`.
	#momentsBefore(from: string, asOf: string): Temporal.Instant[] {
		const { stepMs } = this.#ground;
		const end = Temporal.Instant.from(asOf);
		const fromMs = Temporal.Instant.from(from).epochMilliseconds;
		const moments: Temporal.Instant[] = [];
		for (
			let moment = Temporal.Instant.fromEpochMilliseconds(
				Math.floor(fromMs / stepMs) * stepMs,
			);
			Temporal.Instant.compare(moment, end) < 0;
			moment = moment.add({ milliseconds: stepMs })
		) {
			moments.push(moment);
		}
		return moments;
	}

	#pointOf(at: Temporal.Instant, figure: TimelineSpendingAnswer): TracePoint {
		const { scale, times } = this.#ground;
		const time = at.toString();
		return {
			place: scale.placeOf(time),
			costUsd: figure.costUsd,
			title: `${times.timeOfDay(time)} · ${figureText(figure)}`,
		};
	}

	// Each point is under the pointer from halfway to the one before it to
	// halfway to the one after it; the first from half a step before it, and
	// now up to the right edge, so that what goes on past it says nothing.
	#hitsOf(points: readonly TracePoint[]): Html[] {
		const halfStep = this.#ground.scale.shareOfMs(this.#ground.stepMs) / 2;
		return points.map(({ place, title }, index) => {
			const before = points[index - 1];
			const after = points[index + 1];
			const left =
				before === undefined ? place - halfStep : (before.place + place) / 2;
			const right =
				after === undefined ? FULL_WIDTH : (place + after.place) / 2;
			return html`<rect class="sp-hit" x="${placeText(left)}" y="0" width="${placeText(right - left)}" height="${TRACE_HEIGHT}"><title>${title}</title></rect>`;
		});
	}
}
