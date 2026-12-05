export function isBefore(
	time: Temporal.Instant,
	other: Temporal.Instant,
): boolean {
	return Temporal.Instant.compare(time, other) < 0;
}
