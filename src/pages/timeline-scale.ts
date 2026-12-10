export const FULL_WIDTH = 100;
export const MILLISECONDS_PER_SECOND = 1000;

// A share of the panel's width, as the markup writes it.
export function percentText(share: number, digits = 3): string {
	return `${share.toFixed(digits)}%`;
}

// A bar that goes on is drawn this far past the right edge, so that the drift
// of the panel opens no gap.
const OVERHANG_MS = 20_000;

// Where a bar stands: its left and right edges, as shares of the width.
export type BarPlace = { readonly left: number; readonly right: number };

// The window of the panel laid on its width: `from` at the left edge and
// `asOf` at the right. Every place and every age is counted from the answer's
// two times, never from the clock.
export class TimelineScale {
	readonly #fromMs: number;
	readonly #asOfMs: number;

	constructor(from: string, asOf: string) {
		this.#fromMs = Temporal.Instant.from(from).epochMilliseconds;
		this.#asOfMs = Temporal.Instant.from(asOf).epochMilliseconds;
	}

	get asOfMs(): number {
		return this.#asOfMs;
	}

	// The place of a time, as a share of the width: 0 at the left edge.
	placeOf(time: string): number {
		return this.placeOfMs(Temporal.Instant.from(time).epochMilliseconds);
	}

	placeOfMs(epochMs: number): number {
		return ((epochMs - this.#fromMs) / this.#spanMs) * FULL_WIDTH;
	}

	// The share of the width that a length of time takes.
	shareOfMs(lengthMs: number): number {
		return (lengthMs / this.#spanMs) * FULL_WIDTH;
	}

	// A bar from a time, or the left edge, to a time, or, with none, past the
	// right edge.
	barBetween(start: string, end?: string): BarPlace {
		return {
			left: Math.max(this.placeOf(start), 0),
			right: end === undefined ? this.pastRightEdge : this.placeOf(end),
		};
	}

	// Where what goes on past the right edge ends.
	get pastRightEdge(): number {
		return FULL_WIDTH + this.shareOfMs(OVERHANG_MS);
	}

	// How long before `asOf` a time is, in milliseconds; less than 0 for a time
	// after it.
	ageMs(time: string): number {
		return this.#asOfMs - Temporal.Instant.from(time).epochMilliseconds;
	}

	// The times, in milliseconds, after `from` and up to `asOf`, that fall on
	// each whole `everySeconds` of the clock.
	ticksEvery(everySeconds: number): number[] {
		const everyMs = everySeconds * MILLISECONDS_PER_SECOND;
		const ticks: number[] = [];
		for (
			let tick = (Math.floor(this.#fromMs / everyMs) + 1) * everyMs;
			tick <= this.#asOfMs;
			tick += everyMs
		) {
			ticks.push(tick);
		}
		return ticks;
	}

	get #spanMs(): number {
		return this.#asOfMs - this.#fromMs;
	}
}
