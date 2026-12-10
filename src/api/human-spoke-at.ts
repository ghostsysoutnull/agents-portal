// The key humanSpokeAt of a session in an answer, only when its time is known.
export type HumanSpokeAt = { readonly humanSpokeAt?: Temporal.Instant };

export function humanSpokeAtOf(
	times: ReadonlyMap<number, Temporal.Instant>,
	session: number,
): HumanSpokeAt {
	const humanSpokeAt = times.get(session);
	return humanSpokeAt === undefined ? {} : { humanSpokeAt };
}
