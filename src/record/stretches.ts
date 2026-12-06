import { isBefore } from "./is-before.ts";
// A stretch of time, from its beginning up to its end.
export type Stretch = {
	readonly from: Temporal.Instant;
	readonly to: Temporal.Instant;
};

const NANOSECONDS_PER_MILLISECOND = 1_000_000;

// A set of stretches of time. Stretches that overlap or touch are joined, so
// that no moment is counted twice.
export class Stretches {
	// Oldest first, apart from each other, and none empty.
	readonly #joined: readonly Stretch[];

	constructor(stretches: readonly Stretch[]) {
		this.#joined = joined(stretches.filter(isNotEmpty));
	}

	// The parts of these stretches that lie inside the others.
	cutTo(others: Stretches): Stretches {
		return new Stretches(
			this.#joined.flatMap((stretch) =>
				others.#joined.map((other) => overlapOf(stretch, other)),
			),
		);
	}

	// The parts of these stretches from a moment on.
	startingAt(moment: Temporal.Instant): Stretches {
		return new Stretches(
			this.#joined.map(({ from, to }) => ({ from: laterOf(from, moment), to })),
		);
	}

	// The moments in these stretches or in the others.
	joinedWith(others: Stretches): Stretches {
		return new Stretches([...this.#joined, ...others.#joined]);
	}

	// In whole milliseconds.
	lengthMs(): number {
		const nanoseconds = this.#joined.reduce(
			(total, { from, to }) =>
				total + to.epochNanoseconds - from.epochNanoseconds,
			0n,
		);
		return Math.round(Number(nanoseconds) / NANOSECONDS_PER_MILLISECOND);
	}
}

function joined(stretches: readonly Stretch[]): Stretch[] {
	const byBeginning = sortedByBeginning(stretches);
	const result: Stretch[] = [];
	for (const stretch of byBeginning) {
		const last = result.at(-1);
		if (last !== undefined && !isBefore(last.to, stretch.from)) {
			result[result.length - 1] = {
				from: last.from,
				to: laterOf(last.to, stretch.to),
			};
		} else {
			result.push(stretch);
		}
	}
	return result;
}

// Each beginning is read to nanoseconds once, since a sort asks for it again
// at every comparison. Stretches that begin together keep their order.
function sortedByBeginning(stretches: readonly Stretch[]): Stretch[] {
	return stretches
		.map((stretch) => ({ stretch, beginsAt: stretch.from.epochNanoseconds }))
		.sort((one, other) =>
			one.beginsAt < other.beginsAt
				? -1
				: Number(one.beginsAt > other.beginsAt),
		)
		.map(({ stretch }) => stretch);
}

// Empty when the two do not overlap.
function overlapOf(one: Stretch, other: Stretch): Stretch {
	return {
		from: laterOf(one.from, other.from),
		to: earlierOf(one.to, other.to),
	};
}

function isNotEmpty({ from, to }: Stretch): boolean {
	return isBefore(from, to);
}

export function laterOf(
	one: Temporal.Instant,
	other: Temporal.Instant,
): Temporal.Instant {
	return isBefore(one, other) ? other : one;
}

export function earlierOf(
	one: Temporal.Instant,
	other: Temporal.Instant,
): Temporal.Instant {
	return isBefore(one, other) ? one : other;
}
