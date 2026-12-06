import { projectKeyOf } from "./project-key-of.ts";
import type { ProjectReadings } from "./project-readings.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";
import { type WorkItemTime, WorkItemTimes } from "./work-item-times.ts";
import { type SessionTime, WorkTimes } from "./work-times.ts";

// Works working time and waiting out from the reports and claims in the log.
export class Times {
	readonly #readings: ProjectReadings;

	constructor(readings: ProjectReadings) {
		this.#readings = readings;
	}

	// The time of the sessions that held the work item, inside their claims.
	getOfWorkItem(item: string): WorkItemTime {
		const project = projectKeyOf(item);
		const work = this.#readings.readWork(project);
		const workItems = this.#readings.getWorkItems(project);
		return new WorkItemTimes(work, workItems, new WorkTimes(work)).getOf(item);
	}

	getOfSession(project: string, session: number): SessionTime {
		const times = new WorkTimes(this.#readings.readWork(project));
		if (!times.hasRuns(session)) {
			throw new UnknownSessionError(project, session);
		}
		return times.getOfSession(session);
	}
}
