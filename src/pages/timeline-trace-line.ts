import { FULL_WIDTH } from "./timeline-scale.ts";

// The drawing's own height; its width is the panel's, 100, so that a place
// on the timeline's scale is its x as it is.
export const TRACE_HEIGHT = 30;

const PLACE_DIGITS = 3;
const HEIGHT_DIGITS = 2;

// A point of the trace: its place on the width, its money, and what it says
// under the pointer.
export type TracePoint = {
	readonly place: number;
	readonly costUsd: number;
	readonly title: string;
};

// The points of the trace as the drawing writes them, with the money of now
// going on level past the right edge.
export class TraceLine {
	readonly #top: number;
	readonly #pastRightEdge: number;

	constructor(top: number, pastRightEdge: number) {
		this.#top = top;
		this.#pastRightEdge = pastRightEdge;
	}

	lineOf(points: readonly TracePoint[]): string {
		const now = points.at(-1)?.costUsd ?? 0;
		return [
			...points.map(({ place, costUsd }) => this.#pointText(place, costUsd)),
			this.#pointText(this.#pastRightEdge, now),
		].join(" ");
	}

	// The ground under the line, down to 0 at both its ends.
	areaOf(points: readonly TracePoint[]): string {
		const first = points[0]?.place ?? FULL_WIDTH;
		return [
			this.#pointText(first, 0),
			this.lineOf(points),
			this.#pointText(this.#pastRightEdge, 0),
		].join(" ");
	}

	#pointText(place: number, costUsd: number): string {
		const height = TRACE_HEIGHT * (1 - costUsd / this.#top);
		return `${placeText(place)},${height.toFixed(HEIGHT_DIGITS)}`;
	}
}

export function placeText(place: number): string {
	return place.toFixed(PLACE_DIGITS);
}
