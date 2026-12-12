import type { Hono } from "hono";
import { z } from "zod";
import type { WorktreeChange, WorktreePlace } from "../record/event.ts";
import type {
	ListedWorktree,
	Listing,
	WorktreeBroughtUpToDate,
	WorktreeMade,
	WorktreeScript,
} from "../worktrees/worktree-script.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { CloneGoneError } from "./clone-gone-error.ts";
import { CloneNotReadError } from "./clone-not-read-error.ts";
import type { CloneReader } from "./clone-reader.ts";
import { sessionNumber } from "./fields.ts";
import { parseInput, readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import { NoCloneKnownError } from "./no-clone-known-error.ts";
import type {
	PortalEnv,
	ProjectContext,
	WorktreeContext,
} from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { SessionAtWorkError } from "./session-at-work-error.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";
import type { WorktreeAnswer } from "./worktree-answers.ts";
import type { WorktreeSessions } from "./worktree-sessions.ts";

// What the script then judges as a name. A NUL could not be handed to it.
const name = z
	.string()
	.regex(
		/^[^\r\n\0]{1,100}$/,
		"a name is one line of 1 to 100 characters, with no NUL character",
	);

const Change = z.object({
	session: sessionNumber.optional(),
	// Only the Worktrees page says where it calls from.
	where: z.literal("page").optional(),
});

const Making = Change.extend({ name });

const NameInAddress = z.object({ name });

type Asked = z.output<typeof Change>;

export type WorktreeChangeAddressesSetup = {
	readonly record: PortalRecord;
	readonly cloneReader: CloneReader;
	readonly worktreeSessions: WorktreeSessions;
	readonly worktreeScript: WorktreeScript;
};

// Makes a worktree, brings one up to date and removes one, with the portal's
// own copy of the script, in the clone the portal knows, and records what
// was done. Each refuses in the order the design gives: the body, the
// project and the session, the clone, the list, a session at work, and the
// script's own refusals.
export class WorktreeChangeAddresses {
	readonly #record: PortalRecord;
	readonly #cloneReader: CloneReader;
	readonly #worktreeSessions: WorktreeSessions;
	readonly #worktreeScript: WorktreeScript;

	constructor({
		record,
		cloneReader,
		worktreeSessions,
		worktreeScript,
	}: WorktreeChangeAddressesSetup) {
		this.#record = record;
		this.#cloneReader = cloneReader;
		this.#worktreeSessions = worktreeSessions;
		this.#worktreeScript = worktreeScript;
	}

	addTo(api: Hono<PortalEnv>): void {
		const worktrees = "/projects/:project/worktrees";
		api.post(worktrees, takes({ body: Making }), (context) =>
			this.#make(context),
		);
		api.post(
			`${worktrees}/:name/bring-up-to-date`,
			takes({ body: Change }),
			(context) => this.#bringUpToDate(context),
		);
		api.post(`${worktrees}/:name/remove`, takes({ body: Change }), (context) =>
			this.#remove(context),
		);
	}

	// No session can work in a worktree that is not there yet.
	async #make(context: ProjectContext): Promise<Response> {
		const { name, ...asked } = await readBody(context, Making);
		const project = this.#begin(context, asked);
		const { clone } = await this.#listingOf(project);
		const made = await this.#worktreeScript.make(clone.folder, name);
		this.#recordChange(project, asked.session, madeChange(made, asked));
		const worktree = await this.#answerOf(project, made.worktree);
		return answer(context, { ...made, worktree });
	}

	async #bringUpToDate(context: WorktreeContext): Promise<Response> {
		const { name, asked } = await readChange(context);
		const project = this.#begin(context, asked);
		const folder = await this.#mainFolderToChange(project, name);
		const brought = await this.#worktreeScript.bringUpToDate(folder, name);
		this.#recordChange(project, asked.session, broughtChange(brought, asked));
		const worktree = await this.#answerOf(project, brought.worktree);
		return answer(context, { ...brought, worktree });
	}

	async #remove(context: WorktreeContext): Promise<Response> {
		const { name, asked } = await readChange(context);
		const project = this.#begin(context, asked);
		const folder = await this.#mainFolderToChange(project, name);
		const removing = await this.#worktreeScript.remove(folder, name);
		this.#recordChange(project, asked.session, {
			kind: "worktree-removed",
			details: { ...removing.removed, ...placeOf(asked) },
		});
		return answer(context, removing);
	}

	// The project, then the session, whose sign of life is recorded whatever
	// comes after.
	#begin(context: ProjectContext, { session }: Asked): string {
		const project = context.req.param("project");
		this.#record.projects.get(project);
		recordSignOfLifeIfNamed(context, this.#record, session);
		return project;
	}

	// The clone, as GET reads it: a change never acts on a clone that is not
	// the one the portal knows.
	async #listingOf(project: string): Promise<Listing> {
		const reading = await this.#cloneReader.read(project);
		if ("worktrees" in reading) {
			return reading;
		}
		const { clone } = reading;
		if (clone === null) {
			throw new NoCloneKnownError();
		}
		if ("gone" in clone) {
			throw new CloneGoneError(clone.folder);
		}
		throw new CloneNotReadError(clone.failure);
	}

	// The clone's main folder, unless a live session works in the worktree of
	// the name. A worktree that list does not name is left to the script.
	async #mainFolderToChange(project: string, name: string): Promise<string> {
		const { clone, worktrees } = await this.#listingOf(project);
		const listed = worktrees.find((worktree) => worktree.name === name);
		if (listed !== undefined) {
			const answers = await this.#worktreeSessions.answersFor(project);
			const atWorkLine = answers.findAtWorkLine(listed);
			if (atWorkLine !== undefined) {
				throw new SessionAtWorkError(atWorkLine);
			}
		}
		return clone.folder;
	}

	// The worktree as GET has it, with the sessions as they are once the run
	// has ended.
	async #answerOf(
		project: string,
		listed: ListedWorktree,
	): Promise<WorktreeAnswer> {
		const answers = await this.#worktreeSessions.answersFor(project);
		return answers.answer(listed);
	}

	#recordChange(
		project: string,
		session: number | undefined,
		change: WorktreeChange,
	): void {
		this.#record.worktreeChanges.record(project, change, actorFor(session));
	}
}

// The body first, then the name in the address.
async function readChange(
	context: WorktreeContext,
): Promise<{ readonly name: string; readonly asked: Asked }> {
	const asked = await readBody(context, Change);
	const { name } = parseInput(NameInAddress, {
		name: context.req.param("name"),
	});
	return { name, asked };
}

function madeChange(
	{ worktree, steps }: WorktreeMade,
	asked: Asked,
): WorktreeChange {
	const { name, branch, folder, head } = worktree;
	return {
		kind: "worktree-made",
		details: { name, branch, folder, head, steps, ...placeOf(asked) },
	};
}

function broughtChange(
	{ worktree, from, to, steps }: WorktreeBroughtUpToDate,
	asked: Asked,
): WorktreeChange {
	const { name, branch } = worktree;
	return {
		kind: "worktree-brought-up-to-date",
		details: { name, branch, from, to, steps, ...placeOf(asked) },
	};
}

// The event holds where it was asked only when the call said it.
function placeOf({ where }: Asked): { readonly where?: WorktreePlace } {
	return where === undefined ? {} : { where };
}
