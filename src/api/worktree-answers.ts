import { listText } from "../list-text.ts";
import type { Session } from "../record/sessions.ts";
import { writeSession } from "../session-text.ts";
import { findRealFolder } from "../worktrees/real-folder.ts";
import type { ListedWorktree } from "../worktrees/worktree-script.ts";
import { type LiveSessionAnswer, liveSessionsOf } from "./live-sessions.ts";
import type { PortalRecord } from "./portal-record.ts";
import { shellQuoted } from "./shell-quoted.ts";

// A live session that works in a worktree, and the work item it holds.
export type SessionAtWork = {
	readonly number: number;
	readonly name?: string;
	readonly item?: {
		readonly id: string;
		readonly kind: string;
		readonly title: string;
	};
};

// A worktree as list has it, with the sessions that work in it, and its
// refusals for the page.
export type WorktreeAnswer = ListedWorktree & {
	readonly sessions: readonly SessionAtWork[];
	readonly lastWorked: Temporal.Instant | null;
	readonly canBeRemoved: boolean;
	readonly startCommand?: string;
};

// The sessions of a project by the folder each works in, every folder with its
// symbolic links followed where it is there, and as given otherwise. Each
// folder the sessions gave is read on the disk once.
async function sessionsByFolderOf(
	sessions: readonly Session[],
): Promise<ReadonlyMap<string, readonly Session[]>> {
	const inFolders = sessions.filter(hasFolder);
	const given = new Set(inFolders.map(({ folder }) => folder));
	const realOf = new Map(
		await Promise.all(
			[...given].map(
				async (folder) => [folder, await realOrGiven(folder)] as const,
			),
		),
	);
	return Map.groupBy(inFolders, ({ folder }) => realOf.get(folder) ?? folder);
}

type SessionInFolder = Session & { readonly folder: string };

function hasFolder(session: Session): session is SessionInFolder {
	return session.folder !== undefined;
}

async function realOrGiven(folder: string): Promise<string> {
	return (await findRealFolder(folder)) ?? folder;
}

// The answers of a project's worktrees, with its sessions as they are now.
export async function worktreeAnswersFor(
	record: PortalRecord,
	project: string,
): Promise<WorktreeAnswers> {
	return new WorktreeAnswers(
		await sessionsByFolderOf(record.sessions.getAll(project)),
		liveSessionsOf(record, project),
	);
}

// Answers each worktree with the sessions that work in it: by the folder they
// gave, git naming a worktree's folder with its links followed.
export class WorktreeAnswers {
	readonly #sessionsByFolder: ReadonlyMap<string, readonly Session[]>;
	readonly #liveSessions: ReadonlyMap<number, LiveSessionAnswer>;

	constructor(
		sessionsByFolder: ReadonlyMap<string, readonly Session[]>,
		liveSessions: readonly LiveSessionAnswer[],
	) {
		this.#sessionsByFolder = sessionsByFolder;
		this.#liveSessions = new Map(
			liveSessions.map((live) => [live.session.number, live]),
		);
	}

	answer(listed: ListedWorktree): WorktreeAnswer {
		const working = this.#workingIn(listed);
		const atWork = this.#atWorkOf(working);
		return {
			...listed,
			sessions: atWork,
			lastWorked: lastWorkedOf(working),
			...refusalsOf(listed, atWork),
			...startCommandOf(listed, atWork),
		};
	}

	// The line of the live sessions that work in the worktree, when any does.
	findAtWorkLine(listed: ListedWorktree): string | undefined {
		const atWork = this.#atWorkOf(this.#workingIn(listed));
		return atWork.length === 0 ? undefined : sessionsAtWorkLine(atWork);
	}

	// Every session with the worktree's folder, whatever its state.
	#workingIn({ folder }: ListedWorktree): readonly Session[] {
		return this.#sessionsByFolder.get(folder) ?? [];
	}

	#atWorkOf(working: readonly Session[]): readonly SessionAtWork[] {
		return working.flatMap(({ number }) => {
			const live = this.#liveSessions.get(number);
			return live === undefined ? [] : [sessionAtWorkOf(live)];
		});
	}
}

function sessionAtWorkOf({ session, item }: LiveSessionAnswer): SessionAtWork {
	const { number, name } = session;
	return {
		number,
		...(name === undefined ? {} : { name }),
		...(item === undefined
			? {}
			: { item: { id: item.id, kind: item.kind, title: item.title } }),
	};
}

// The newest sign of life of the sessions, whatever their state.
function lastWorkedOf(sessions: readonly Session[]): Temporal.Instant | null {
	const times = sessions.map(({ lastSignOfLife }) => lastSignOfLife);
	return times.sort(Temporal.Instant.compare).at(-1) ?? null;
}

type Refusals = Pick<
	WorktreeAnswer,
	"upToDateRefusal" | "removeRefusal" | "canBeRemoved"
>;

// A live session at work there refuses both, in place of the script's lines.
function refusalsOf(
	listed: ListedWorktree,
	atWork: readonly SessionAtWork[],
): Refusals {
	if (atWork.length === 0) {
		const { upToDateRefusal, removeRefusal } = listed;
		return {
			upToDateRefusal,
			removeRefusal,
			canBeRemoved: removeRefusal === null,
		};
	}
	const line = sessionsAtWorkLine(atWork);
	return { upToDateRefusal: line, removeRefusal: line, canBeRemoved: false };
}

// Such as: Session 62 "rebased commits design" and session 64 "public site
// page" work here.
function sessionsAtWorkLine(atWork: readonly SessionAtWork[]): string {
	const sessions = listText(
		atWork.map(({ number, name }) => writeSession(number, name)),
	);
	const verb = atWork.length === 1 ? "works" : "work";
	return `${sessions.charAt(0).toUpperCase()}${sessions.slice(1)} ${verb} here.`;
}

// For the main folder, and a worktree with a name and a branch, that no live
// session works in and whose folder is there.
function startCommandOf(
	listed: ListedWorktree,
	atWork: readonly SessionAtWork[],
): Pick<WorktreeAnswer, "startCommand"> {
	const { folder, main, name, branch, gone } = listed;
	const isStartable = main || (name !== null && branch !== null);
	if (!isStartable || gone || atWork.length > 0) {
		return {};
	}
	return { startCommand: `cd ${shellQuoted(folder)} && claude` };
}
