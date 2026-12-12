import type { Hono } from "hono";
import { z } from "zod";
import { SLICE_RECORDING } from "../record/slices.ts";
import { actorFor } from "./actors.ts";
import { sessionNumber, sliceNumber } from "./fields.ts";
import { GroupAddresses } from "./group-addresses.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { recordSignOfLifeIfNamed } from "./work-item-addresses.ts";

// That it names every slice once is the record's to judge, after the sign of
// life.
const SliceOrder = z.object({
	slices: z.array(sliceNumber),
	session: sessionNumber.optional(),
});

// The addresses of a project's slices: the groups' addresses, with the epics
// named beside a slice, and the order of the slices.
export class SliceAddresses {
	readonly #record: PortalRecord;
	readonly #groups: GroupAddresses<"slice">;

	constructor(record: PortalRecord) {
		this.#record = record;
		this.#groups = new GroupAddresses(record, {
			field: "slice",
			plural: "slices",
			groups: record.slices,
			standings: record.sliceStandings,
			archiving: {
				archive: (named, actor) => record.archive.archiveSlice(named, actor),
				restore: (named, actor) => record.archive.restoreSlice(named, actor),
			},
			unknown: SLICE_RECORDING.unknown,
			alongside: { field: "epic", plural: "epics", groups: record.epics },
		});
	}

	addTo(api: Hono<PortalEnv>): void {
		this.#groups.addTo(api);
		api.post(
			"/projects/:project/slice-order",
			takes({ body: SliceOrder }),
			(context) => this.#setOrder(context),
		);
	}

	async #setOrder(context: ProjectContext): Promise<Response> {
		const { session, slices } = await readBody(context, SliceOrder);
		recordSignOfLifeIfNamed(context, this.#record, session);
		const project = context.req.param("project");
		this.#record.slices.setOrder({ project, slices }, actorFor(session));
		return this.#groups.getAll(context);
	}
}
