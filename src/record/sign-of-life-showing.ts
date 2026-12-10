import type { RecordedEvent } from "./event.ts";

// The events of a session that are no sign of life of it. The measure of its
// tool call: the call's own sign of life came before it, or the call was
// refused before it and leaves a dead session dead. The share of its context:
// the status line sends it also while the session does nothing.
const NO_SIGN_OF_LIFE: ReadonlySet<RecordedEvent["kind"]> = new Set([
	"tool-call-measured",
	"context-reported",
]);

// Reads events oldest first and says which session the last one shows alive.
// Any event done by a session does, but those that are no sign of life. Once a
// session has handed off, the handoff was its last sign of life: nothing
// recorded for it later is one.
export class SignOfLifeShowing {
	readonly #handedOff = new Set<number>();
	#sessionShown: number | undefined;

	apply(event: RecordedEvent): void {
		this.#sessionShown = this.#shownBy(event);
		if (event.kind === "handoff-recorded" && this.#sessionShown !== undefined) {
			this.#handedOff.add(this.#sessionShown);
		}
	}

	// The session the event last applied shows alive, if it shows one.
	sessionShown(): number | undefined {
		return this.#sessionShown;
	}

	#shownBy(event: RecordedEvent): number | undefined {
		if (event.actor.kind !== "session" || NO_SIGN_OF_LIFE.has(event.kind)) {
			return undefined;
		}
		return this.#handedOff.has(event.actor.session)
			? undefined
			: event.actor.session;
	}
}
