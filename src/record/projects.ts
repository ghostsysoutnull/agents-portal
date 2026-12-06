import type { Actor, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { ProjectKeyTakenError } from "./project-key-taken-error.ts";
import { UnknownProjectError } from "./unknown-project-error.ts";

export type Project = { readonly key: string; readonly name: string };

export class Projects {
	readonly #log: EventLog;

	constructor(log: EventLog) {
		this.#log = log;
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
		return this.#log.getAllEvents().flatMap(toProjects);
	}

	get(key: string): Project {
		return getProjectIn(this.#log.getEvents(key), key);
	}

	#find(key: string): Project | undefined {
		return findProjectIn(this.#log.getEvents(key));
	}
}

// For a caller that reads the project's events itself, so that it reads them
// once. Refuses a project that does not exist.
export function getProjectIn(
	events: readonly RecordedEvent[],
	key: string,
): Project {
	const project = findProjectIn(events);
	if (!project) {
		throw new UnknownProjectError(key);
	}
	return project;
}

function findProjectIn(events: readonly RecordedEvent[]): Project | undefined {
	return events.flatMap(toProjects)[0];
}

function toProjects(event: RecordedEvent): Project[] {
	if (event.kind !== "project-created") {
		return [];
	}
	return [{ key: event.project, name: event.details.name }];
}
