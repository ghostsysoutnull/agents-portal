import type { Hono } from "hono";
import { z } from "zod";
import {
	STEPS_OUTCOMES,
	type WorktreeChange,
	type WorktreePlace,
} from "../record/event.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { COMMIT_ID_EXAMPLE, folder, sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

// A change reported here was run at the terminal.
const TERMINAL: WorktreePlace = "terminal";

const name = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]{0,39}$/,
		"a name is 1 to 40 lower-case letters, digits and dashes, starting with a letter",
	);

// The rules of a refusal make it the name; it is kept all the same.
const branch = z
	.string()
	.regex(
		/^[^\r\n\0]{1,250}$/,
		"a branch is one line of 1 to 250 characters, with no NUL character",
	);

const commit = z
	.string()
	.regex(
		/^[0-9a-f]{7,40}$/,
		"a commit is 7 to 40 characters, each a digit or a letter from a to f",
	)
	.meta({ examples: [COMMIT_ID_EXAMPLE] });

const steps = z.enum(STEPS_OUTCOMES);

const session = sessionNumber.optional();

// Each kind holds its own fields, and no other: where among them, as this
// address says it.
const Report = z.discriminatedUnion("what", [
	z
		.strictObject({
			what: z.literal("made"),
			name,
			branch,
			folder,
			head: commit,
			steps,
			session,
		})
		.transform(({ what, session, ...fields }) =>
			reported(what, session, {
				kind: "worktree-made",
				details: atTheTerminal(fields),
			}),
		),
	z
		.strictObject({
			what: z.literal("brought-up-to-date"),
			name,
			branch,
			from: commit,
			to: commit,
			steps,
			session,
		})
		.transform(({ what, session, ...fields }) =>
			reported(what, session, {
				kind: "worktree-brought-up-to-date",
				details: atTheTerminal(fields),
			}),
		),
	z
		.strictObject({
			what: z.literal("removed"),
			name,
			branch,
			head: commit,
			session,
		})
		.transform(({ what, session, ...fields }) =>
			reported(what, session, {
				kind: "worktree-removed",
				details: atTheTerminal(fields),
			}),
		),
]);

// A report as it is recorded, with what was done as the caller named it.
type Reported = {
	readonly what: string;
	readonly session: number | undefined;
	readonly change: WorktreeChange;
};

function reported(
	what: string,
	session: number | undefined,
	change: WorktreeChange,
): Reported {
	return { what, session, change };
}

function atTheTerminal<Details extends object>(
	details: Details,
): Details & { readonly where: WorktreePlace } {
	return { ...details, where: TERMINAL };
}

// Records what the worktree script did from the terminal: a worktree made,
// brought up to date or removed. It does not look whether the worktree is
// there.
export class WorktreeReportsAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.post(
			"/projects/:project/worktrees/reports",
			takes({ body: Report }),
			(context) => this.#takeReport(context),
		);
	}

	// The body, then the project, then the session, as the calls that change
	// something refuse them.
	async #takeReport(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const { what, session, change } = await readBody(context, Report);
		this.#record.projects.get(project);
		recordSignOfLifeIfNamed(context, this.#record, session);
		this.#record.worktreeChanges.record(project, change, actorFor(session));
		return answer(context, { report: { what, ...change.details } });
	}
}
