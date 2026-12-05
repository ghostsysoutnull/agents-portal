import type { Actor, Branch } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import { type Commit, Repository } from "./repository.ts";
import { eventsOfState, type RepositoryState } from "./state-events.ts";

// Where the portal has each branch, and the commits that are not pushed,
// oldest first.
export type RepositoryStanding = {
	readonly branches: readonly Branch[];
	readonly notPushed: readonly string[];
};

// A project's commits and where its branches stand, as a script sends them.
export class Commits {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// All the events of the state, or none: a state with a commit missing
	// throws CommitMissingError.
	takeState(state: RepositoryState, actor: Actor): void {
		const repository = this.#load(state.project);
		this.#log.addAll(eventsOfState(repository, state, actor));
	}

	// Newest first.
	getAll(project: string): readonly Commit[] {
		return this.#load(project).getCommitsOldestFirst().reverse();
	}

	getRepository(project: string): RepositoryStanding {
		const repository = this.#load(project);
		const notPushed = repository
			.getCommitsOldestFirst()
			.filter((commit) => commit.state === "not-pushed")
			.map((commit) => commit.id);
		return { branches: repository.getBranches(), notPushed };
	}

	#load(project: string): Repository {
		const { key } = this.#projects.get(project);
		return new Repository(this.#log.getEvents(key));
	}
}
