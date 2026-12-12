import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
	Actor,
	RecordedEvent,
	TitleAndDescription,
} from "../record/event.ts";
import type { GroupField } from "../record/groupings.ts";
import type {
	Group,
	GroupNamedBy,
	GroupRecording,
	NewGroup,
} from "../record/groups.ts";
import type { Standing, StandingOf } from "../record/standings.ts";
import { actorFor } from "./actors.ts";
import { answer } from "./came-back.ts";
import { sessionNumber, title, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { groupTitlesOf } from "./group-titles-of.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import { namedAmong } from "./number-and-title.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { repositoryWebOf } from "./repository-web.ts";
import { sessionNamesOf } from "./session-names.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

// What the addresses of a slice and of an epic do alike: read, write, archive
// and bring back a group made of a title and a description, under its number
// in the address, and answer it with its state and the counts of its work
// items by status.

const NewGroupBody = z.object({
	title,
	description: z.string(),
	session: sessionNumber.optional(),
});

const GroupEditBody = z
	.object({
		title: title.optional(),
		description: z.string().optional(),
		session: sessionNumber.optional(),
	})
	.refine(
		({ title, description }) =>
			title !== undefined || description !== undefined,
		"an edit names at least one of title and description",
	);

const ArchivingBody = z.object({ session: sessionNumber.optional() });

// What the addresses of one field need of the record, and of the other field
// whose groups an answer names beside the group.
export type GroupAddressSide<Field extends GroupField> = {
	readonly field: Field;
	// The word of the addresses and of the answers: "slices" or "epics".
	readonly plural: string;
	readonly groups: {
		create(newGroup: NewGroup, actor: Actor): number;
		edit(
			edit: GroupNamedBy<Field> & Partial<TitleAndDescription>,
			actor: Actor,
		): void;
		get(named: GroupNamedBy<Field>): Group;
		getHistory(named: GroupNamedBy<Field>): readonly RecordedEvent[];
	};
	readonly standings: {
		getOf(named: GroupNamedBy<Field>): Standing<string>;
		getAll(project: string): readonly StandingOf<string>[];
	};
	// The archive's rules for a group of the field.
	readonly archiving: {
		archive(named: GroupNamedBy<Field>, actor: Actor): void;
		restore(named: GroupNamedBy<Field>, actor: Actor): void;
	};
	// Refuses a number the project has no group of.
	readonly unknown: GroupRecording["unknown"];
	readonly alongside: {
		readonly field: GroupField;
		readonly plural: string;
		// The archived included, since a work item may be in an archived one.
		readonly groups: { getAllWithArchived(project: string): readonly Group[] };
	};
};

// The address of one group of either field.
type GroupContext = Context<
	PortalEnv,
	"/projects/:project/slices/:number" | "/projects/:project/epics/:number"
>;

// A write as the record takes it: what it says and who makes it.
type GroupWrite<Values> = {
	readonly values: Values;
	readonly actor: Actor;
};

// The addresses of a project's groups of one field.
export class GroupAddresses<Field extends GroupField> {
	readonly #record: PortalRecord;
	readonly #side: GroupAddressSide<Field>;

	constructor(record: PortalRecord, side: GroupAddressSide<Field>) {
		this.#record = record;
		this.#side = side;
	}

	addTo(api: Hono<PortalEnv>): void {
		const groups = `/projects/:project/${this.#side.plural}`;
		api.get(groups, (context) => this.getAll(context));
		api.post(groups, takes({ body: NewGroupBody }), (context) =>
			this.#create(context),
		);
		api.get(`${groups}/:number`, (context) => this.#get(context));
		api.post(
			`${groups}/:number/edit`,
			takes({ body: GroupEditBody }),
			(context) => this.#edit(context),
		);
		api.post(
			`${groups}/:number/archive`,
			takes({ body: ArchivingBody }),
			(context) => this.#archive(context),
		);
		api.post(
			`${groups}/:number/restore`,
			takes({ body: ArchivingBody }),
			(context) => this.#restore(context),
		);
	}

	getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const all = this.#side.standings
			.getAll(project)
			.map(({ group, standing }) => withState(group, standing));
		return answer(context, { [this.#side.plural]: all });
	}

	async #create(context: ProjectContext): Promise<Response> {
		const { values, actor } = await readCreation(context, this.#record);
		const number = this.#side.groups.create(values, actor);
		return this.#answerWithGroup(context, this.#named(values.project, number));
	}

	#get(context: GroupContext): Response {
		const named = this.#getNamed(context);
		const { field, groups, standings, alongside } = this.#side;
		const standing = standings.getOf(named);
		const names = sessionNamesOf(this.#record, named.project);
		const titles = groupTitlesOf(this.#record, named.project);
		return answer(context, {
			asOf: this.#record.log.now(),
			[field]: {
				...withState(groups.get(named), standing),
				history: groups
					.getHistory(named)
					.map((event) => names.withActorName(titles.withTitlesIn(event))),
			},
			items: standing.workItems,
			[alongside.plural]: namedAmong(
				alongside.groups.getAllWithArchived(named.project),
				standing.workItems.map((workItem) => workItem[alongside.field]),
			),
			...repositoryWebOf(this.#record, named.project),
		});
	}

	async #edit(context: GroupContext): Promise<Response> {
		const { values, actor } = await readEdit(context, this.#record);
		const named = this.#getNamed(context);
		this.#side.groups.edit({ ...named, ...values }, actor);
		return this.#answerWithGroup(context, named);
	}

	async #archive(context: GroupContext): Promise<Response> {
		const actor = await readArchiving(context, this.#record);
		const named = this.#getNamed(context);
		this.#side.archiving.archive(named, actor);
		return this.#answerWithGroup(context, named);
	}

	async #restore(context: GroupContext): Promise<Response> {
		const actor = await readArchiving(context, this.#record);
		const named = this.#getNamed(context);
		this.#side.archiving.restore(named, actor);
		return this.#answerWithGroup(context, named);
	}

	// The project is looked for first. A number that is not a whole number from
	// 1 names nothing, as one the project does not have.
	#getNamed(context: GroupContext): GroupNamedBy<Field> {
		const { key } = this.#record.projects.get(context.req.param("project"));
		const number = context.req.param("number");
		if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
			throw this.#side.unknown(key, number);
		}
		return this.#named(key, Number(number));
	}

	// A key computed from a type parameter is typed as any text, hence the
	// assertion.
	#named(project: string, number: number): GroupNamedBy<Field> {
		return { project, [this.#side.field]: number } as GroupNamedBy<Field>;
	}

	#answerWithGroup(
		context: ProjectContext,
		named: GroupNamedBy<Field>,
	): Response {
		const { field, groups, standings } = this.#side;
		const group = withState(groups.get(named), standings.getOf(named));
		return answer(context, { [field]: group });
	}
}

// Reads a creation's body, then records the sign of life of the session it
// names.
async function readCreation(
	context: ProjectContext,
	record: PortalRecord,
): Promise<GroupWrite<NewGroup>> {
	const { session, ...values } = await readBody(context, NewGroupBody);
	recordSignOfLifeIfNamed(context, record, session);
	const project = context.req.param("project");
	return { values: { project, ...values }, actor: actorFor(session) };
}

// Reads an edit's body, then records the sign of life of the session it names.
async function readEdit(
	context: ProjectContext,
	record: PortalRecord,
): Promise<GroupWrite<Partial<TitleAndDescription>>> {
	const { session, ...values } = await readBody(context, GroupEditBody);
	recordSignOfLifeIfNamed(context, record, session);
	return { values, actor: actorFor(session) };
}

// Reads the body of an archive or of a bringing back, then records the sign of
// life of the session it names. Answers with who makes it.
async function readArchiving(
	context: ProjectContext,
	record: PortalRecord,
): Promise<Actor> {
	const { session } = await readBody(context, ArchivingBody);
	recordSignOfLifeIfNamed(context, record, session);
	return actorFor(session);
}

// The group, its state and the counts of its work items by status.
function withState(group: Group, { state, counts }: Standing<string>): object {
	return { ...group, state, counts };
}
