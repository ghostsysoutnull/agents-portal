import type { Hono } from "hono";
import { z } from "zod";
import type { ClaimOfWorkItem } from "../record/claims.ts";
import type { Actor } from "../record/event.ts";
import { projectKeyOf } from "../record/project-key-of.ts";
import { UnknownWorkItemError } from "../record/unknown-work-item-error.ts";
import type { WorkItem } from "../record/work-items.ts";
import { actorFor } from "./actors.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { commitAnswer } from "./commit-answer.ts";
import {
	cause,
	epicNumber,
	searchText,
	sessionName,
	sessionNumber,
	sliceNumber,
	text,
	title,
	workItemKind,
	workItemStatus,
} from "./fields.ts";
import { groupTitlesOf } from "./group-titles-of.ts";
import { readBody, readQuery } from "./input.ts";
import { takes } from "./named-input.ts";
import { sliceAndEpicOf } from "./number-and-title.ts";
import type {
	PortalEnv,
	ProjectContext,
	WorkItemContext,
} from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { repositoryWebOf } from "./repository-web.ts";
import { runOnWorkItemAnswer } from "./run-answers.ts";
import { sessionNamesOf } from "./session-names.ts";

const ItemsQuery = z.object({
	text: searchText.optional(),
	kind: workItemKind.optional(),
	status: workItemStatus.optional(),
});

const NewWorkItem = z
	.object({
		kind: workItemKind,
		title,
		description: z.string(),
		slice: sliceNumber.optional(),
		epic: epicNumber.optional(),
		session: sessionNumber.optional(),
		claim: z.boolean().optional(),
		sessionName: sessionName.optional(),
	})
	.refine((body) => body.claim !== true || body.session !== undefined, {
		message: "a claim needs the session that claims",
		path: ["session"],
	})
	.refine((body) => body.claim === true || body.sessionName === undefined, {
		message: "a name comes with a claim",
		path: ["sessionName"],
	});

const NewClaim = z.object({
	session: sessionNumber,
	sessionName: sessionName.optional(),
});

const NewFinish = z.object({
	session: sessionNumber,
	closingNote: text.optional(),
	cause: cause.optional(),
});

const WorkItemEdit = z
	.object({
		title: title.optional(),
		description: z.string().optional(),
		kind: workItemKind.optional(),
		session: sessionNumber.optional(),
	})
	.refine(
		({ title, description, kind }) =>
			[title, description, kind].some((value) => value !== undefined),
		"an edit names at least one of title, description and kind",
	);

// A number of null takes the work item out of its slice or its epic, and is
// named all the same. A made sample names both, so the example names one.
const Placing = z
	.object({
		slice: sliceNumber.nullable().optional(),
		epic: epicNumber.nullable().optional(),
		session: sessionNumber.optional(),
	})
	.refine(
		({ slice, epic }) => (slice === undefined) !== (epic === undefined),
		"a placing names one of slice and epic, and not both",
	)
	.meta({ examples: [{ slice: 1, session: 1 }] });

// The slice or the epic a placing names: a number, or null for none.
type Placed = {
	readonly item: string;
	readonly number: number | null;
};

const NewNote = z.object({ text, session: sessionNumber.optional() });

// The addresses of a project's work items.
export class WorkItemAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const item = "/projects/:project/items/:item";
		const items = "/projects/:project/items";
		api.get(items, takes({ query: ItemsQuery }), (context) =>
			this.#getAll(context),
		);
		api.post(items, takes({ body: NewWorkItem }), (context) =>
			this.#create(context),
		);
		api.get(item, (context) => this.#get(context));
		api.post(`${item}/claim`, takes({ body: NewClaim }), (context) =>
			this.#claim(context),
		);
		api.post(`${item}/finish`, takes({ body: NewFinish }), (context) =>
			this.#finish(context),
		);
		api.post(`${item}/edit`, takes({ body: WorkItemEdit }), (context) =>
			this.#edit(context),
		);
		api.post(`${item}/place`, takes({ body: Placing }), (context) =>
			this.#place(context),
		);
		api.post(`${item}/note`, takes({ body: NewNote }), (context) =>
			this.#addNote(context),
		);
	}

	#getAll(context: ProjectContext): Response {
		const { text, ...narrowing } = readQuery(context, ItemsQuery);
		const query = { project: context.req.param("project"), ...narrowing };
		const items =
			text === undefined
				? this.#record.workItems.getNarrowed(query)
				: this.#record.search.findWorkItems({ ...query, text });
		return answer(context, { items });
	}

	async #create(context: ProjectContext): Promise<Response> {
		const project = context.req.param("project");
		const { session, claim, sessionName, ...described } = await readBody(
			context,
			NewWorkItem,
		);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const newWorkItem = { project, ...described };
		const id =
			claim === true && session !== undefined
				? this.#record.claims.beginOnNewItem(newWorkItem, session, sessionName)
				: this.#record.workItems.create(newWorkItem, actorFor(session));
		return this.#answerWithSessionName(context, { id, session });
	}

	#get(context: WorkItemContext): Response {
		const workItem = this.#getInProject(context);
		const {
			log,
			workItems,
			findingModels,
			runs,
			times,
			rework,
			retrospectives,
		} = this.#record;
		const retrospective = retrospectives.findNumberOfItem(workItem.id);
		return answer(context, {
			asOf: log.now(),
			item: workItem,
			...sliceAndEpicOf(this.#record, workItem),
			findings: findingModels.getFindingsOfWorkItem(workItem.id),
			...this.#partsNamingSessions(workItem.id),
			...(workItem.cause === undefined
				? {}
				: { cause: workItems.get(workItem.cause) }),
			defectsCaused: workItems.getCausedBy(workItem.id),
			runs: runs.getOfWorkItem(workItem.id).map(runOnWorkItemAnswer),
			time: times.getOfWorkItem(workItem.id),
			rework: rework.getOfWorkItem(workItem.id),
			...(retrospective === undefined ? {} : { retrospective }),
			...repositoryWebOf(this.#record, projectKeyOf(workItem.id)),
		});
	}

	// The parts of a work item's answer that name sessions, each session with
	// the name it has now beside its number.
	#partsNamingSessions(id: string) {
		const { notes, claims, workItems, commits } = this.#record;
		const names = sessionNamesOf(this.#record, projectKeyOf(id));
		const titles = groupTitlesOf(this.#record, projectKeyOf(id));
		return {
			notes: notes.getAll(id).map((note) => names.withActorName(note)),
			claims: claims
				.getOfWorkItem(id)
				.map((claim) => names.withSessionName(claimAnswer(claim))),
			history: workItems
				.getHistory(id)
				.map((event) => names.withActorName(titles.withTitlesIn(event))),
			commits: commits
				.getOfWorkItem(id)
				.map((commit) => names.withSessionName(commitAnswer(commit))),
		};
	}

	async #claim(context: WorkItemContext): Promise<Response> {
		const newClaim = await readBody(context, NewClaim);
		const { session } = newClaim;
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = this.#getInProject(context);
		this.#record.claims.begin({ item: id, ...newClaim });
		return this.#answerWithSessionName(context, { id, session });
	}

	async #finish(context: WorkItemContext): Promise<Response> {
		const finish = await readBody(context, NewFinish);
		recordSignOfLifeIfNamed(context, this.#record, finish.session);
		const { id } = this.#getInProject(context);
		this.#record.claims.finish({ item: id, ...finish });
		const retrospectiveDue = this.#record.retrospectives.findDue(
			context.req.param("project"),
		);
		return answer(context, {
			item: this.#record.workItems.get(id),
			...(retrospectiveDue === undefined ? {} : { retrospectiveDue }),
		});
	}

	async #edit(context: WorkItemContext): Promise<Response> {
		const { session, ...values } = await readBody(context, WorkItemEdit);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = this.#getInProject(context);
		this.#record.workItems.edit({ item: id, ...values }, actorFor(session));
		return this.#answerWithItem(context, id);
	}

	async #place(context: WorkItemContext): Promise<Response> {
		const { slice, epic, session } = await readBody(context, Placing);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = this.#getInProject(context);
		const actor = actorFor(session);
		if (slice !== undefined) {
			this.#placeInSlice({ item: id, number: slice }, actor);
		} else if (epic !== undefined) {
			this.#placeInEpic({ item: id, number: epic }, actor);
		}
		return this.#answerWithItem(context, id);
	}

	#placeInSlice({ item, number }: Placed, actor: Actor): void {
		if (number === null) {
			this.#record.workItems.takeOutOfSlice(item, actor);
		} else {
			this.#record.workItems.place({ item, slice: number }, actor);
		}
	}

	#placeInEpic({ item, number }: Placed, actor: Actor): void {
		if (number === null) {
			this.#record.workItems.takeOutOfEpic(item, actor);
		} else {
			this.#record.workItems.placeInEpic({ item, epic: number }, actor);
		}
	}

	async #addNote(context: WorkItemContext): Promise<Response> {
		const { text, session } = await readBody(context, NewNote);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const { id } = this.#getInProject(context);
		this.#record.notes.add({ item: id, text }, actorFor(session));
		return this.#answerWithNotes(context, id);
	}

	#getInProject(context: WorkItemContext): WorkItem {
		return getWorkItemInProject(this.#record, context.req.param());
	}

	#answerWithItem(context: ProjectContext, id: string): Response {
		return answer(context, { item: this.#record.workItems.get(id) });
	}

	#answerWithNotes(context: ProjectContext, id: string): Response {
		return answer(context, this.#withNotes(id));
	}

	// With the name the session of the body has after the write, if it has one.
	#answerWithSessionName(
		context: ProjectContext,
		{ id, session }: WrittenBy,
	): Response {
		const project = context.req.param("project");
		const sessionName =
			session === undefined
				? undefined
				: this.#record.sessions.get(project, session).name;
		return answer(context, {
			...this.#withNotes(id),
			...(sessionName === undefined ? {} : { sessionName }),
		});
	}

	#withNotes(id: string) {
		const item = this.#record.workItems.get(id);
		return { item, notes: this.#record.notes.getAll(id) };
	}
}

// A work item written, and the session of the body, if it names one.
type WrittenBy = {
	readonly id: string;
	readonly session: number | undefined;
};

// On a work item the claim's work item goes without saying.
function claimAnswer({ item: _item, ...claim }: ClaimOfWorkItem) {
	return claim;
}

// A work item as an address names it: by its project and its id.
export type WorkItemParams = {
	readonly project: string;
	readonly item: string;
};

// The record finds a work item by its id alone, and the id names its own
// project: one of another project is answered as one that does not exist.
export function getWorkItemInProject(
	record: PortalRecord,
	{ project, item }: WorkItemParams,
): WorkItem {
	const { key } = record.projects.get(project);
	if (projectKeyOf(item) !== key) {
		throw new UnknownWorkItemError(item);
	}
	return record.workItems.get(item);
}

// A call that names no session gives no sign of life.
export function recordSignOfLifeIfNamed(
	context: ProjectContext,
	record: PortalRecord,
	session: number | undefined,
): void {
	if (session !== undefined) {
		const project = context.req.param("project");
		recordSignOfLife(context, record.signsOfLife, { project, session });
	}
}
