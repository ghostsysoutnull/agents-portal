// A clock with no time zone is in UTC.
export const DEFAULT_TIME_ZONE = "UTC";

export interface Clock {
	now(): Temporal.Instant;
	// The id of a time zone, such as Europe/Lisbon.
	readonly timeZone?: string;
}
