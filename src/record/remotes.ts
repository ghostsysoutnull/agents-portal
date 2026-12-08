import type { Branch, RecordedEvent, RemoteRecordedDetails } from "./event.ts";

// A remote of the clone whose address is on GitHub, with its web address.
export type Remote = { readonly name: string; readonly web: string };

// The remote that git names when a repository is cloned.
const ORIGIN = "origin";

// The remotes a project's events have recorded and that are not gone, by
// their names.
export class Remotes {
	readonly #webs = new Map<string, string>();

	record({ remote, web }: RemoteRecordedDetails): void {
		if (web === undefined) {
			this.#webs.delete(remote);
		} else {
			this.#webs.set(remote, web);
		}
	}

	// Whether the portal has the remote: a branch of the clone has none.
	has(remote: string | undefined): boolean {
		return remote !== undefined && this.#webs.has(remote);
	}

	// In the order of their names, compared as plain text.
	getAll(): Remote[] {
		return [...this.#webs].map(([name, web]) => ({ name, web })).sort(byName);
	}

	// The web address of the repository: that of origin when the portal has
	// it, otherwise that of the first remote by name. Absent with no remote.
	findRepositoryWeb(): string | undefined {
		return this.#webs.get(ORIGIN) ?? this.getAll()[0]?.web;
	}

	// What a state's remotes add: each remote that is new or has another web
	// address, in the order given, then each that the state lacks, as gone, in
	// the order of their names.
	getChangesTo(stated: readonly Remote[]): RemoteRecordedDetails[] {
		const statedNames = new Set(stated.map(({ name }) => name));
		const changed = stated
			.filter(({ name, web }) => this.#webs.get(name) !== web)
			.map(({ name, web }) => ({ remote: name, web }));
		const gone = this.getAll()
			.filter(({ name }) => !statedNames.has(name))
			.map(({ name }) => ({ remote: name }));
		return [...changed, ...gone];
	}

	// The web address of the commit's page, by the first of the branches given
	// that is of a remote with a web address. Absent when none is.
	findCommitWeb(
		commit: string,
		branches: readonly Branch[],
	): string | undefined {
		const web = branches
			.map(({ remote }) =>
				remote === undefined ? undefined : this.#webs.get(remote),
			)
			.find((found) => found !== undefined);
		return web === undefined ? undefined : `${web}/commit/${commit}`;
	}
}

// The remotes that the events given have recorded, read in one pass over
// them, with no commit and no branch read.
export function remotesOf(events: readonly RecordedEvent[]): Remotes {
	const remotes = new Remotes();
	for (const event of events) {
		if (event.kind === "remote-recorded") {
			remotes.record(event.details);
		}
	}
	return remotes;
}

// Names are compared as plain text, so "Z" comes before "a". A remote is had
// once by its name.
function byName(first: Remote, second: Remote): number {
	return first.name < second.name ? -1 : 1;
}
