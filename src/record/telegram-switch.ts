import type { Actor, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { ProjectReadings } from "./project-readings.ts";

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
	readonly #readings: ProjectReadings;

	constructor(log: EventLog, readings: ProjectReadings) {
		this.#log = log;
		this.#readings = readings;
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
		return this.#findLastTurn(project)?.details.on ?? false;
	}

	// The time of the turn that turned it on, while it is on. A turn on while
	// it is on adds none, so the last turn is that one.
	onSince(project: string): Temporal.Instant | undefined {
		const lastTurn = this.#findLastTurn(project);
		return lastTurn?.details.on ? lastTurn.at : undefined;
	}

	#findLastTurn(project: string): TurnEvent | undefined {
		this.#readings.getProject(project);
		return this.#log.getEvents(project).findLast(isTurn);
	}
}

function isTurn(event: RecordedEvent): event is TurnEvent {
	return event.kind === "telegram-switched";
}
