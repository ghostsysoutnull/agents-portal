// The time with any fraction of a second cut off.
export function inWholeSeconds(at: Temporal.Instant): Temporal.Instant {
	return at.round({ smallestUnit: "second", roundingMode: "floor" });
}
