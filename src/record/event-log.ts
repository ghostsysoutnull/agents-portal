import type { DatabaseSync } from "node:sqlite";
import { type Clock, DEFAULT_TIME_ZONE } from "./clock.ts";
import type { Actor, EventBody, NewEvent, RecordedEvent } from "./event.ts";

const REFUSE =
	"SELECT RAISE(ABORT, 'the event log is add-only: add a new event instead')";

// Stored with all nine digits so that the text sorts in the order of time.
const NANOSECOND_DIGITS = 9;

const CREATE_EVENT_TABLE = `
	CREATE TABLE IF NOT EXISTS event (
		sequence INTEGER PRIMARY KEY AUTOINCREMENT,
		at TEXT NOT NULL,
		project TEXT NOT NULL,
		actor TEXT NOT NULL,
		kind TEXT NOT NULL,
		details TEXT NOT NULL
	);
	CREATE TRIGGER IF NOT EXISTS event_no_update BEFORE UPDATE ON event
	BEGIN ${REFUSE}; END;
	CREATE TRIGGER IF NOT EXISTS event_no_delete BEFORE DELETE ON event
	BEGIN ${REFUSE}; END;
	-- INSERT OR REPLACE removes the old row without firing the delete trigger.
	CREATE TRIGGER IF NOT EXISTS event_no_replace BEFORE INSERT ON event
	WHEN EXISTS (SELECT 1 FROM event WHERE sequence = NEW.sequence)
	BEGIN ${REFUSE}; END;
`;

type EventRow = {
	sequence: number;
	at: string;
	project: string;
	actor: string;
	kind: string;
	details: string;
};

const NO_EVENTS: readonly RecordedEvent[] = Object.freeze([]);

export class EventLog {
	readonly #database: DatabaseSync;
	readonly #clock: Clock;
	readonly #keptByProject = new Map<string, readonly RecordedEvent[]>();
	#keptAll: readonly RecordedEvent[] = NO_EVENTS;
	#highestKept = 0;

	constructor(database: DatabaseSync, clock: Clock) {
		this.#database = database;
		this.#clock = clock;
		database.exec(CREATE_EVENT_TABLE);
	}

	now(): Temporal.Instant {
		return this.#clock.now();
	}

	timeZone(): string {
		return this.#clock.timeZone ?? DEFAULT_TIME_ZONE;
	}

	add(event: NewEvent): void {
		this.#insert(event);
	}

	addAll(events: readonly NewEvent[]): void {
		this.#database.exec("BEGIN");
		try {
			for (const event of events) {
				this.#insert(event);
			}
			this.#database.exec("COMMIT");
		} catch (error) {
			this.#database.exec("ROLLBACK");
			throw error;
		}
	}

	getEvents(project: string): readonly RecordedEvent[] {
		this.#takeInNewEvents();
		return this.#keptByProject.get(project) ?? NO_EVENTS;
	}

	getAllEvents(): readonly RecordedEvent[] {
		this.#takeInNewEvents();
		return this.#keptAll;
	}

	#takeInNewEvents(): void {
		const rows = this.#database
			.prepare("SELECT * FROM event WHERE sequence > ? ORDER BY sequence")
			.all(this.#highestKept) as EventRow[];
		const newest = rows.at(-1);
		if (newest === undefined) {
			return;
		}
		const events = rows.map(toRecordedEvent);
		this.#keptAll = Object.freeze([...this.#keptAll, ...events]);
		for (const [project, added] of groupedByProject(events)) {
			const before = this.#keptByProject.get(project) ?? NO_EVENTS;
			this.#keptByProject.set(project, Object.freeze([...before, ...added]));
		}
		this.#highestKept = newest.sequence;
	}

	#insert(event: NewEvent): void {
		this.#database
			.prepare(
				"INSERT INTO event (at, project, actor, kind, details) VALUES (?, ?, ?, ?, ?)",
			)
			.run(
				this.#clock
					.now()
					.toString({ fractionalSecondDigits: NANOSECOND_DIGITS }),
				event.project,
				JSON.stringify(event.actor),
				event.kind,
				JSON.stringify(event.details),
			);
	}
}

function groupedByProject(
	events: readonly RecordedEvent[],
): Map<string, RecordedEvent[]> {
	const groups = new Map<string, RecordedEvent[]>();
	for (const event of events) {
		const group = groups.get(event.project) ?? [];
		group.push(event);
		groups.set(event.project, group);
	}
	return groups;
}

function toRecordedEvent(row: EventRow): RecordedEvent {
	// The database cannot promise that a kind comes with its details.
	const body = {
		kind: row.kind,
		details: deepFrozen(JSON.parse(row.details)),
	} as EventBody;
	return Object.freeze({
		sequence: row.sequence,
		at: Temporal.Instant.from(row.at),
		project: row.project,
		actor: deepFrozen(JSON.parse(row.actor)) as Actor,
		...body,
	});
}

// Freezes what JSON.parse made, and everything inside it.
function deepFrozen<Value>(value: Value): Value {
	if (typeof value === "object" && value !== null) {
		for (const inner of Object.values(value)) {
			deepFrozen(inner);
		}
		Object.freeze(value);
	}
	return value;
}
