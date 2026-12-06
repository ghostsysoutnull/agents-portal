import type { EventLog } from "../../src/record/event-log.ts";
import { ProjectReadings } from "../../src/record/project-readings.ts";
import { Silence } from "../../src/record/silence.ts";

// What the tests hand the classes that read the log through what is kept.
export function readingsOf(log: EventLog): ProjectReadings {
	return new ProjectReadings(log, new Silence());
}
