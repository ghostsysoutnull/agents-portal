// Claude Code's reports carry its own clock's times, which may be a little
// ahead of the portal's: a time after the end counts as no time.
export function lengthBetween(from: string, to: string): string {
	const lengthMs = Temporal.Instant.from(from)
		.until(Temporal.Instant.from(to))
		.total("milliseconds");
	return lengthText(Math.max(lengthMs, 0));
}

// A length of time as every page writes it: 12 s, 4 min, 2 h 5 min, or with
// days from 24 hours on, 3 d 4 h. Cut to whole seconds, never rounded up.
export function lengthText(lengthMs: number): string {
	const { days, hours, minutes, seconds } = Temporal.Duration.from({
		milliseconds: Math.trunc(lengthMs),
	}).round({
		largestUnit: "days",
		smallestUnit: "seconds",
		roundingMode: "trunc",
	});
	if (days > 0) {
		return `${days} d ${hours} h`;
	}
	if (hours > 0) {
		return `${hours} h ${minutes} min`;
	}
	return minutes > 0 ? `${minutes} min` : `${seconds} s`;
}
