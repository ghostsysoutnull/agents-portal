import { z } from "zod";
import type { Actor, TitleAndDescription } from "../record/event.ts";
import type { Projects } from "../record/projects.ts";
import type { Standing, StandingOf } from "../record/standings.ts";
import type {
	NewTitledThing,
	TitledKind,
	TitledNamed,
	TitledThing,
} from "../record/titled-things.ts";
import { actorFor } from "./actors.ts";
import { sessionNumber, title, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { readBody } from "./input.ts";
import type { ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

// What the addresses of a slice and of an epic read alike: the body that
// creates or edits a thing made of a title and a description, and the thing's
// number in the address; and what they answer alike: the thing with its state.

const NewTitledThingBody = z.object({
	title,
	description: z.string(),
	session: sessionNumber.optional(),
});

const TitledEditBody = z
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

// A write as the record takes it: what it says and who makes it.
type TitledWrite<Values> = {
	readonly values: Values;
	readonly actor: Actor;
};

// A number in the address, as text, of a thing of the kind.
type NumberInAddress = {
	readonly project: string;
	readonly number: string;
	readonly kind: TitledKind;
};

// Reads a creation's body, then records the sign of life of the session it
// names.
export async function readCreation(
	context: ProjectContext,
	record: PortalRecord,
): Promise<TitledWrite<NewTitledThing>> {
	const { session, ...values } = await readBody(context, NewTitledThingBody);
	recordSignOfLifeIfNamed(context, record, session);
	const project = context.req.param("project");
	return { values: { project, ...values }, actor: actorFor(session) };
}

// Reads an edit's body, then records the sign of life of the session it names.
export async function readEdit(
	context: ProjectContext,
	record: PortalRecord,
): Promise<TitledWrite<Partial<TitleAndDescription>>> {
	const { session, ...values } = await readBody(context, TitledEditBody);
	recordSignOfLifeIfNamed(context, record, session);
	return { values, actor: actorFor(session) };
}

// The project is looked for first. A number that is not a whole number from
// 1 names nothing, as one the project does not have.
export function getNamedInAddress(
	projects: Projects,
	{ project, number, kind }: NumberInAddress,
): TitledNamed {
	const { key } = projects.get(project);
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw kind.unknown(key, number);
	}
	return { project: key, number: Number(number) };
}

// Where the addresses of one kind read a thing and how far it is.
export type TitledReading<Named> = {
	readonly things: { get(named: Named): TitledThing };
	readonly standings: { getOf(named: Named): Standing<string> };
};

// The thing, its state and the counts of its work items by status.
export function getWithState<Named>(
	reading: TitledReading<Named>,
	named: Named,
): object {
	return withState(reading.things.get(named), reading.standings.getOf(named));
}

// Each thing of the project in its order, with its state and the counts of its
// work items by status, from one reading of the work items.
export function getAllWithState(
	standings: { getAll(project: string): readonly StandingOf<string>[] },
	project: string,
): object[] {
	return standings
		.getAll(project)
		.map(({ thing, standing }) => withState(thing, standing));
}

// The thing, its state and the counts of its work items by status.
export function withState(
	thing: TitledThing,
	{ state, counts }: Standing<string>,
): object {
	return { ...thing, state, counts };
}
