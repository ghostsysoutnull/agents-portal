// A time as the clock on the wall shows it: HH:MM:SS. Used by the pages and by
// the lines the portal logs.
export function clockTimeOf(time: Temporal.ZonedDateTime): string {
	return time.toPlainTime().toString({ smallestUnit: "second" });
}
