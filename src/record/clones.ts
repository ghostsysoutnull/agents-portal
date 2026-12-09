import type { Actor, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";

// The clone a project's worktrees are in: its main folder, as it was given.
export type Clone = { readonly folder: string };

type LocatedEvent = Extract<RecordedEvent, { kind: "clone-located" }>;

// Where each project's clone is, worked out from the clones located. A
// project has one clone: the one located last.
export class Clones {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// The folder the project has already adds no event.
	locate(project: string, folder: string, actor: Actor): void {
		if (this.get(project)?.folder === folder) {
			return;
		}
		this.#log.add({
			project,
			actor,
			kind: "clone-located",
			details: { folder },
		});
	}

	get(project: string): Clone | undefined {
		this.#projects.get(project);
		const located = this.#log.getEvents(project).findLast(isLocated);
		return located === undefined
			? undefined
			: { folder: located.details.folder };
	}
}

function isLocated(event: RecordedEvent): event is LocatedEvent {
	return event.kind === "clone-located";
}
