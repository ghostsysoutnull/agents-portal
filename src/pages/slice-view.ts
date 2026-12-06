import type { ProjectIdentity } from "./activity-head.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupView } from "./group-view.ts";
import { GroupWorkItemsTable, MARKED_ROWS } from "./group-work-items-table.ts";
import { locationHead } from "./location-head.ts";
import type { SliceAnswer } from "./slice-answer.ts";
import { SLICE_LABELS } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";

// The Slice page: one slice and its work items, as of when it was loaded, made
// from what its slice address answers.
export function sliceView(
	project: ProjectIdentity,
	answer: SliceAnswer,
	timeZone: string,
): GroupView {
	const { asOf, slice, items, epics } = answer;
	const times = new TimeText(timeZone, asOf);
	const page = {
		project: project.key,
		times,
		kind: SLICE,
		group: slice,
		items,
	};
	return new GroupView(page, {
		head: locationHead(times, {
			project,
			place: `${SLICE.heading} ${slice.number}`,
			asOf,
		}),
		descriptionHeading: "What it is",
		labels: SLICE_LABELS,
		columnsClass: "slice-columns",
		table: new GroupWorkItemsTable(
			project.key,
			{ kind: EPIC, groups: epics },
			MARKED_ROWS,
		),
	});
}
