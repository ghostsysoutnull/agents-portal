import { GroupTitles } from "../record/group-titles.ts";
import type { PortalRecord } from "./portal-record.ts";

// The title each slice and each epic of a project has now, read once for an
// answer that names them in a history.
export function groupTitlesOf(
	record: PortalRecord,
	project: string,
): GroupTitles {
	return new GroupTitles(record.log.getEvents(project));
}
