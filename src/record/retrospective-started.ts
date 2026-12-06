import type { RecordedEvent } from "./event.ts";

export type RetrospectiveStartedEvent = RecordedEvent & {
	readonly kind: "retrospective-started";
	readonly actor: { readonly kind: "session"; readonly session: number };
};

export function isRetrospectiveStarted(
	event: RecordedEvent,
): event is RetrospectiveStartedEvent {
	return (
		event.kind === "retrospective-started" && event.actor.kind === "session"
	);
}
