import type { EventBody, RecordedEvent, TitleAndDescription } from "./event.ts";
import type { GroupField } from "./groupings.ts";
import {
	creationReading,
	editReading,
	type GroupRecording,
	presentAs,
} from "./groups.ts";

// The event kinds of each field's groups and placings.
const EVENT_KINDS = {
	slice: {
		created: "slice-created",
		edited: "slice-edited",
		archived: "slice-archived",
		restored: "slice-restored",
		placed: "item-placed",
	},
	epic: {
		created: "epic-created",
		edited: "epic-edited",
		archived: "epic-archived",
		restored: "epic-restored",
		placed: "item-placed-in-epic",
	},
} as const satisfies Record<
	GroupField,
	{
		created: EventBody["kind"];
		edited: EventBody["kind"];
		archived: EventBody["kind"];
		restored: EventBody["kind"];
		placed: EventBody["kind"];
	}
>;

type DetailsOfKind<Kind extends EventBody["kind"]> = Extract<
	EventBody,
	{ kind: Kind }
>["details"];

type Holds<Details, Shape> = [Details] extends [Shape] ? true : false;

type Require<Check extends true> = Check;

// Fails to compile when an event of a field's kinds does not hold its number
// under the name of the field, which the assertions below rely on.
export type EventsHoldTheirNumber = [
	Require<
		Holds<
			DetailsOfKind<typeof EVENT_KINDS.slice.created>,
			{ slice: number } & TitleAndDescription
		>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.slice.edited>, { slice: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.slice.archived>, { slice: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.slice.restored>, { slice: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.slice.placed>, { slice?: number }>
	>,
	Require<
		Holds<
			DetailsOfKind<typeof EVENT_KINDS.epic.created>,
			{ epic: number } & TitleAndDescription
		>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.epic.edited>, { epic: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.epic.archived>, { epic: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.epic.restored>, { epic: number }>
	>,
	Require<
		Holds<DetailsOfKind<typeof EVENT_KINDS.epic.placed>, { epic?: number }>
	>,
];

// The details of an event of a group or of a placing, whose number is under
// the name of the field.
type FieldDetails = Partial<TitleAndDescription> &
	Readonly<Record<string, number | string | undefined>>;

// Reads the details by the key, as the recording does; only events of its
// kinds are read so.
function detailsOf(event: RecordedEvent): FieldDetails {
	return event.details as unknown as FieldDetails;
}

// How the events of the groups of one field and the placings of work items in
// them are written and read, each with the number under the name of the field.
// The key is computed from the field, which TypeScript types as any text, so
// each written event is asserted; EventsHoldTheirNumber keeps the assertion
// true.
export function groupRecording(
	field: GroupField,
	unknown: GroupRecording["unknown"],
): GroupRecording {
	const { created, edited, archived, restored, placed } = EVENT_KINDS[field];
	return {
		field,
		createdEvent: (number, values) =>
			({
				kind: created,
				details: { [field]: number, ...values },
			}) as EventBody,
		editedEvent: (number, values) =>
			({
				kind: edited,
				details: { [field]: number, ...values },
			}) as EventBody,
		archivedEvent: (number) =>
			({ kind: archived, details: { [field]: number } }) as EventBody,
		restoredEvent: (number) =>
			({ kind: restored, details: { [field]: number } }) as EventBody,
		read(event) {
			if (event.kind === created) {
				const details = detailsOf(event);
				return creationReading(
					Number(details[field]),
					details as TitleAndDescription,
				);
			}
			if (event.kind === edited) {
				const details = detailsOf(event);
				return editReading(Number(details[field]), details);
			}
			if (event.kind === archived || event.kind === restored) {
				const change = event.kind === archived ? "archived" : "restored";
				return { change, number: Number(detailsOf(event)[field]) };
			}
			return undefined;
		},
		placedEvent: ({ item, into, from }) =>
			({
				kind: placed,
				details: {
					item,
					...presentAs(field, into),
					...presentAs("from", from),
				},
			}) as EventBody,
		readPlacing(event: RecordedEvent) {
			if (event.kind !== placed) {
				return undefined;
			}
			const details = detailsOf(event);
			return {
				item: String(details.item),
				into: details[field] as number | undefined,
				from: details.from as number | undefined,
			};
		},
		unknown,
	};
}
