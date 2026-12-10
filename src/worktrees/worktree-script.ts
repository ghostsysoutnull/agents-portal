import { z } from "zod";
import { STEPS_OUTCOMES } from "../record/event.ts";
import { NoSuchWorktreeError } from "./no-such-worktree-error.ts";
import type { ScriptEnd, ScriptRunning } from "./script-runner.ts";
import { WorktreeChangeStoppedError } from "./worktree-change-stopped-error.ts";
import { WorktreeScriptFailedError } from "./worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "./worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "./worktrees-not-read-in-time-error.ts";

// How long the portal lets the script's list run.
export const WORKTREE_LIST_LIMIT = Temporal.Duration.from({ seconds: 20 });

// How long the portal lets a make, a bring-up-to-date or a remove run.
export const WORKTREE_CHANGE_LIMIT = Temporal.Duration.from({ minutes: 15 });

const REFUSED = 1;

const ListedWorktree = z.object({
	folder: z.string(),
	name: z.string().nullable(),
	main: z.boolean(),
	gone: z.boolean(),
	branch: z.string().nullable(),
	head: z.string().nullable(),
	behind: z.int().nullable(),
	notPushed: z.int().nullable(),
	notCommitted: z.int().nullable(),
	ignored: z.array(z.string()).nullable(),
	ignoredCount: z.int().nullable(),
	upToDateRefusal: z.string().nullable(),
	removeRefusal: z.string().nullable(),
});

// What list answers: the clone, and its worktrees with the main folder first.
// In the script's JSON, none is null.
const Listing = z.object({
	clone: z.object({
		folder: z.string(),
		mainBranch: z.string().nullable(),
		lastFetch: z.string().nullable(),
		changing: z.boolean(),
	}),
	worktrees: z.array(ListedWorktree),
});

export type Listing = z.output<typeof Listing>;
export type ListedClone = Listing["clone"];
export type ListedWorktree = Listing["worktrees"][number];

// A worktree the script made or brought up to date has its name, its branch
// and its commit.
const ChangedWorktree = ListedWorktree.extend({
	name: z.string(),
	branch: z.string(),
	head: z.string(),
});

const warning = z.string().optional();

const Made = z.object({
	worktree: ChangedWorktree,
	steps: z.enum(STEPS_OUTCOMES),
	stepsOutput: z.string().optional(),
	warning,
});

const BroughtUpToDate = Made.extend({ from: z.string(), to: z.string() });

const Removed = z.object({
	removed: z.object({ name: z.string(), branch: z.string(), head: z.string() }),
	warning,
});

export type WorktreeMade = z.output<typeof Made>;
export type WorktreeBroughtUpToDate = z.output<typeof BroughtUpToDate>;
export type WorktreeRemoved = z.output<typeof Removed>;

const RefusedRun = z.object({ refusal: z.string() });

// The portal records the change itself, having asked which sessions work
// there itself: --asked leaves out both of the script's calls to it.
const ASKED = "--asked";
const UNDO_CONFLICT = "--undo-conflict";
const JSON_ANSWER = "--json";

// What runs the script: list with its limit, and a change with its own.
export type WorktreeScriptRunners = {
	readonly list: ScriptRunning;
	readonly change: ScriptRunning;
};

// The portal's own copy of the worktree script, run with --json, and read by
// "What the portal reads of a run": an answer, a refusal with its line, or a
// failure. Each command runs in the folder given, the clone's main folder.
export class WorktreeScript {
	readonly #runners: WorktreeScriptRunners;

	constructor(runners: WorktreeScriptRunners) {
		this.#runners = runners;
	}

	// The clone of the folder and its worktrees, as list reads them.
	async list(folder: string): Promise<Listing> {
		const end = await this.#runners.list.run(folder, ["list", JSON_ANSWER]);
		if (end.kind === "stopped") {
			throw new WorktreesNotReadInTimeError(end.limit);
		}
		return answerOf(end, Listing);
	}

	// A conflict undoes the worktree it made, and is refused.
	async make(folder: string, name: string): Promise<WorktreeMade> {
		const options = [UNDO_CONFLICT];
		return this.#change({ folder, command: "make", name, options }, Made);
	}

	// A conflict undoes the rebase, and is refused.
	async bringUpToDate(
		folder: string,
		name: string,
	): Promise<WorktreeBroughtUpToDate> {
		const options = [UNDO_CONFLICT];
		const change = { folder, command: "bring-up-to-date", name, options };
		return this.#change(change, BroughtUpToDate);
	}

	async remove(folder: string, name: string): Promise<WorktreeRemoved> {
		return this.#change(
			{ folder, command: "remove", name, options: [] },
			Removed,
		);
	}

	async #change<Schema extends z.ZodType>(
		{ folder, command, name, options }: ChangeRun,
		schema: Schema,
	): Promise<z.output<Schema>> {
		const args = [command, name, JSON_ANSWER, ...options, ASKED];
		const end = await this.#runners.change.run(folder, args);
		if (end.kind === "stopped") {
			throw new WorktreeChangeStoppedError(end.limit);
		}
		return changeAnswerOf(end, { name, schema });
	}
}

// A run of make, bring-up-to-date or remove, in the clone's main folder.
type ChangeRun = {
	readonly folder: string;
	readonly command: string;
	readonly name: string;
	readonly options: readonly string[];
};

// A change refused because there is no worktree of the name is told apart
// from the other refusals.
function changeAnswerOf<Schema extends z.ZodType>(
	end: Ended,
	{ name, schema }: { readonly name: string; readonly schema: Schema },
): z.output<Schema> {
	try {
		return answerOf(end, schema);
	} catch (error) {
		throw isNoSuchWorktree(error, name) ? new NoSuchWorktreeError(name) : error;
	}
}

function isNoSuchWorktree(error: unknown, name: string): boolean {
	return (
		error instanceof WorktreeScriptRefusedError &&
		error.message === NoSuchWorktreeError.lineFor(name)
	);
}

type Ended = Extract<ScriptEnd, { kind: "ended" }>;

function answerOf<Schema extends z.ZodType>(
	{ code, output, errorOutput }: Ended,
	schema: Schema,
): z.output<Schema> {
	const written = findJson(output);
	const answer = schema.safeParse(written);
	if (code === 0 && answer.success) {
		return answer.data;
	}
	const refused = RefusedRun.safeParse(written);
	if (code === REFUSED && refused.success) {
		throw new WorktreeScriptRefusedError(refused.data.refusal);
	}
	throw new WorktreeScriptFailedError(lastLineOf(errorOutput));
}

function findJson(output: string): unknown {
	try {
		return JSON.parse(output);
	} catch {
		return undefined;
	}
}

function lastLineOf(output: string): string {
	return output.trimEnd().split("\n").at(-1) ?? "";
}
