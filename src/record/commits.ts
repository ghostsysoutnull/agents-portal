import { CommitReading, type CommitWork } from "./commit-reading.ts";
import type { Actor, Branch, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Projects } from "./projects.ts";
import { type Remote, remotesOf } from "./remotes.ts";
import {
	type Commit,
	type CommitsNotPushed,
	Repository,
} from "./repository.ts";
import { eventsOfState, type RepositoryState } from "./state-events.ts";

// Where the portal has each branch, the commits that are not pushed, oldest
// first, and the remotes it has, in the order of their names.
export type RepositoryStanding = {
	readonly branches: readonly Branch[];
	readonly notPushed: readonly string[];
	readonly remotes: readonly Remote[];
};

// A commit with its work items and its session, as they are now.
export type CommitDetail = Commit & CommitWork;

// A project's commits and where its branches stand, as a script sends them.
export class Commits {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #readings: ProjectReadings;

	constructor(log: EventLog, projects: Projects, readings: ProjectReadings) {
		this.#log = log;
		this.#projects = projects;
		this.#readings = readings;
	}

	// All the events of the state, or none: a state with a commit missing
	// throws CommitMissingError.
	takeState(state: RepositoryState, actor: Actor): void {
		const repository = new Repository(this.#getEvents(state.project));
		this.#log.addAll(eventsOfState(repository, state, actor));
	}

	// Newest first.
	getAll(project: string): readonly CommitDetail[] {
		return this.#getDetailsOldestFirst(project, () => true).reverse();
	}

	// The commits that name the work item, oldest first.
	getOfWorkItem(item: string): readonly CommitDetail[] {
		return this.#getDetailsOldestFirst(projectKeyOf(item), (commit) =>
			commit.names.includes(item),
		);
	}

	getRepository(project: string): RepositoryStanding {
		const repository = new Repository(this.#getEvents(project));
		const notPushed = repository
			.getCommitsOldestFirst()
			.filter((commit) => commit.state === "not-pushed")
			.map((commit) => commit.id);
		return {
			branches: repository.getBranches(),
			notPushed,
			remotes: repository.getRemotes(),
		};
	}

	// Absent while the portal has no commit of the project.
	findNotPushed(project: string): CommitsNotPushed | undefined {
		return new Repository(this.#getEvents(project)).findCommitsNotPushed();
	}

	// The web address of the project's repository on GitHub, by its remotes
	// alone. Absent while the portal has no remote of the project.
	findRepositoryWeb(project: string): string | undefined {
		return remotesOf(this.#getEvents(project)).findRepositoryWeb();
	}

	// Only of the commits wanted, since a commit's session costs.
	#getDetailsOldestFirst(
		project: string,
		isWanted: (commit: Commit) => boolean,
	): CommitDetail[] {
		const events = this.#getEvents(project);
		const reading = new CommitReading(
			this.#readings.getWorkItems(project),
			this.#readings.readClaims(project, this.#log.now()),
		);
		return new Repository(events)
			.getCommitsOldestFirst()
			.filter(isWanted)
			.map((commit) => ({ ...commit, ...reading.getWorkOf(commit) }));
	}

	#getEvents(project: string): readonly RecordedEvent[] {
		const { key } = this.#projects.get(project);
		return this.#log.getEvents(key);
	}
}
