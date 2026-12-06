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

export class EventLog {
	readonly #database: DatabaseSync;
	readonly #clock: Clock;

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
		const rows = this.#database
			.prepare("SELECT * FROM event WHERE project = ? ORDER BY sequence")
			.all(project) as EventRow[];
		return rows.map(toRecordedEvent);
	}

	getAllEvents(): readonly RecordedEvent[] {
		const rows = this.#database
			.prepare("SELECT * FROM event ORDER BY sequence")
			.all() as EventRow[];
		return rows.map(toRecordedEvent);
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

function toRecordedEvent(row: EventRow): RecordedEvent {
	// The database cannot promise that a kind comes with its details.
	const body = {
		kind: row.kind,
		details: JSON.parse(row.details),
	} as EventBody;
	return {
		sequence: row.sequence,
		at: Temporal.Instant.from(row.at),
		project: row.project,
		actor: JSON.parse(row.actor) as Actor,
		...body,
	};
}
