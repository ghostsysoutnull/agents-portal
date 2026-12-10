import type { ProjectReadings } from "./project-readings.ts";

// When the human last spoke to each session of a project, as the readings keep
// it, so that no answer reads the log again for it.
export class HumanSpokeTimes {
	readonly #readings: ProjectReadings;

	constructor(readings: ProjectReadings) {
		this.#readings = readings;
	}

	// The time of each session whose time is known, by its number, ended and
	// dead sessions included. Refuses a project that does not exist.
	getOf(project: string): ReadonlyMap<number, Temporal.Instant> {
		this.#readings.getProject(project);
		return this.#readings.readHumanSpokeTimes(project);
	}
}
