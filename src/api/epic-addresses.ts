import type { Hono } from "hono";
import { EPIC_RECORDING } from "../record/epics.ts";
import { GroupAddresses } from "./group-addresses.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// The addresses of a project's epics: the groups' addresses, with the slices
// named beside an epic.
export class EpicAddresses {
	readonly #groups: GroupAddresses<"epic">;

	constructor(record: PortalRecord) {
		this.#groups = new GroupAddresses(record, {
			field: "epic",
			plural: "epics",
			groups: record.epics,
			standings: record.epicStandings,
			archiving: {
				archive: (named, actor) => record.archive.archiveEpic(named, actor),
				restore: (named, actor) => record.archive.restoreEpic(named, actor),
			},
			unknown: EPIC_RECORDING.unknown,
			alongside: { field: "slice", plural: "slices", groups: record.slices },
		});
	}

	addTo(api: Hono<PortalEnv>): void {
		this.#groups.addTo(api);
	}
}
