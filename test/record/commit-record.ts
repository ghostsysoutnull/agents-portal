import { DatabaseSync } from "node:sqlite";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, Branch } from "../../src/record/event.ts";

export const api: Actor = { kind: "api" };

// A commit's id, told apart by its last characters.
export function commitId(tail: string): string {
	return tail.padStart(40, "0");
}

export type StateCommit = {
	readonly id: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
};

type CommitOptions = { readonly at?: string; readonly message?: string };

// A commit as a state brings it, by default made at 10:00 and naming no id.
export function stateCommit(
	id: string,
	parents: readonly string[],
	{ at = "2026-12-05T10:00:00Z", message = "A change" }: CommitOptions = {},
): StateCommit {
	return {
		id,
		parents,
		message,
		author: "Ada Lovelace",
		at: Temporal.Instant.from(at),
	};
}

export const main = (tip: string): Branch => ({ name: "main", tip });
export const next = (tip: string): Branch => ({ name: "next", tip });
export const originMain = (tip: string): Branch => ({
	name: "main",
	remote: "origin",
	tip,
});
export const originNext = (tip: string): Branch => ({
	name: "next",
	remote: "origin",
	tip,
});

export type CommitRecord = PortalRecord & {
	// Sets the clock to the time given, as ISO 8601 text.
	readonly setTime: (time: string) => void;
	// Takes a state of AP's repository from an API caller.
	readonly takeState: (
		commits: readonly StateCommit[],
		branches: readonly Branch[],
	) => void;
	// The kind and the details of each event of AP of the kinds given, oldest
	// first.
	readonly getEvents: (...kinds: string[]) => readonly object[];
};

// The projects AP and XY, each with the tasks 1 to 5, and the sessions 1 and
// 2 of AP, opened at 09:00 of 2026-12-05. A session is dead after 30 minutes
// of silence.
export function recordWithTwoProjects(): CommitRecord {
	let now = Temporal.Instant.from("2026-12-05T09:00:00Z");
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	for (const [key, name] of [
		["AP", "Agents Portal"],
		["XY", "Another project"],
	] as const) {
		record.projects.create({ key, name }, api);
		for (const number of [1, 2, 3, 4, 5]) {
			const title = `Task ${number} of ${key}`;
			record.workItems.create(
				{ project: key, kind: "task", title, description: "" },
				api,
			);
		}
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		setTime: (time) => {
			now = Temporal.Instant.from(time);
		},
		takeState: (commits, branches) =>
			record.commits.takeState({ project: "AP", commits, branches }, api),
		getEvents: (...kinds) =>
			record.log
				.getEvents("AP")
				.filter((event) => kinds.includes(event.kind))
				.map(({ kind, details }) => ({ kind, details })),
	};
}
