import type { Actor, WorktreeChange } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";

// Records each worktree made, brought up to date or removed. The portal keeps
// no list of worktrees: git has it, and the events are their history.
export class WorktreeChanges {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	record(project: string, change: WorktreeChange, actor: Actor): void {
		this.#projects.get(project);
		this.#log.add({ project, actor, ...change });
	}
}
