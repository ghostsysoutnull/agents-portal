export function isBefore(
	time: Temporal.Instant,
	other: Temporal.Instant,
): boolean {
	return time.epochNanoseconds < other.epochNanoseconds;
}

export function compareTimes(
	time: Temporal.Instant,
	other: Temporal.Instant,
): number {
	if (isBefore(time, other)) {
		return -1;
	}
	return isBefore(other, time) ? 1 : 0;
}
