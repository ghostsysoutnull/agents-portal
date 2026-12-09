import { z } from "zod";
import type { ScriptEnd, ScriptRunning } from "./script-runner.ts";
import { WorktreeScriptFailedError } from "./worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "./worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "./worktrees-not-read-in-time-error.ts";

// How long the portal lets the script's list run.
export const WORKTREE_LIST_LIMIT = Temporal.Duration.from({ seconds: 20 });

const REFUSED = 1;

// What list answers: the clone, and its worktrees with the main folder first.
// In the script's JSON, none is null.
const Listing = z.object({
	clone: z.object({
		folder: z.string(),
		mainBranch: z.string().nullable(),
		lastFetch: z.string().nullable(),
		changing: z.boolean(),
	}),
	worktrees: z.array(
		z.object({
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
		}),
	),
});

export type Listing = z.output<typeof Listing>;
export type ListedClone = Listing["clone"];
export type ListedWorktree = Listing["worktrees"][number];

const RefusedRun = z.object({ refusal: z.string() });

// The portal's own copy of the worktree script, run with --json, and read by
// "What the portal reads of a run": an answer, a refusal with its line, or a
// failure.
export class WorktreeScript {
	readonly #runner: ScriptRunning;

	constructor(runner: ScriptRunning) {
		this.#runner = runner;
	}

	// The clone of the folder and its worktrees, as list reads them.
	async list(folder: string): Promise<Listing> {
		const end = await this.#runner.run(folder, ["list", "--json"]);
		if (end.kind === "stopped") {
			throw new WorktreesNotReadInTimeError(end.limit);
		}
		return answerOf(end, Listing);
	}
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
