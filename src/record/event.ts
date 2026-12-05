export type Actor =
	| { readonly kind: "session"; readonly session: number }
	| { readonly kind: "api" };

export type EventDetails = { readonly [name: string]: unknown };

export type NewEvent = {
	readonly project: string;
	readonly actor: Actor;
	readonly kind: string;
	readonly details: EventDetails;
};

export type RecordedEvent = NewEvent & {
	readonly sequence: number;
	readonly at: Temporal.Instant;
};
