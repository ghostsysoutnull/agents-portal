import type { Actor, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { getProjectIn } from "./projects.ts";

// A project's switch turned on or off.
export type SwitchTurn = {
	readonly project: string;
	readonly on: boolean;
};

type TurnEvent = Extract<RecordedEvent, { kind: "telegram-switched" }>;

// Whether Telegram is on for a project, worked out from the project's turns
// of its switch. A project that was never turned is off.
export class TelegramSwitch {
	readonly #log: EventLog;

	constructor(log: EventLog) {
		this.#log = log;
	}

	// Answers whether it added a turn: a turn to what the switch is already
	// adds none.
	turn({ project, on }: SwitchTurn, actor: Actor): boolean {
		if (this.isOn(project) === on) {
			return false;
		}
		this.#log.add({
			project,
			actor,
			kind: "telegram-switched",
			details: { on },
		});
		return true;
	}

	isOn(project: string): boolean {
		const events = this.#log.getEvents(project);
		getProjectIn(events, project);
		return events.findLast(isTurn)?.details.on ?? false;
	}
}

function isTurn(event: RecordedEvent): event is TurnEvent {
	return event.kind === "telegram-switched";
}
