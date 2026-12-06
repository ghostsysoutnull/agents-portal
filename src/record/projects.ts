import type { Actor, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { ProjectKeyTakenError } from "./project-key-taken-error.ts";
import type { ProjectReadings } from "./project-readings.ts";

export type Project = { readonly key: string; readonly name: string };

export class Projects {
	readonly #log: EventLog;
	readonly #readings: ProjectReadings;

	constructor(log: EventLog, readings: ProjectReadings) {
		this.#log = log;
		this.#readings = readings;
	}

	create(project: Project, actor: Actor): void {
		if (this.#find(project.key)) {
			throw new ProjectKeyTakenError(project.key);
		}
		this.#log.add({
			project: project.key,
			actor,
			kind: "project-created",
			details: { name: project.name },
		});
	}

	getAll(): readonly Project[] {
		return this.#log
			.getAllEvents()
			.flatMap((event) => projectCreatedBy(event) ?? []);
	}

	get(key: string): Project {
		return this.#readings.getProject(key);
	}

	#find(key: string): Project | undefined {
		return this.#readings.findProject(key);
	}
}

// The project an event creates, if it does.
export function projectCreatedBy(event: RecordedEvent): Project | undefined {
	return event.kind === "project-created"
		? { key: event.project, name: event.details.name }
		: undefined;
}
