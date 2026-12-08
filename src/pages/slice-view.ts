import type { ProjectIdentity } from "./activity-head.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupPager } from "./group-pager.ts";
import { GroupView } from "./group-view.ts";
import { GroupWorkItemsTable } from "./group-work-items-table.ts";
import { controlledHead } from "./location-head.ts";
import { pathLinksTo } from "./path-links.ts";
import type { SliceAnswer, SlicesAnswer } from "./slice-answer.ts";
import { SLICE_LABELS } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";
import { PILLED_ROWS } from "./work-item-pills.ts";

// The Slice page: one slice and its work items, as of when it was loaded, made
// from what its slice address answers, and from the list of the project's
// slices, which its head's control holds.
export function sliceView(
	project: ProjectIdentity,
	{ answer, all }: { readonly answer: SliceAnswer; readonly all: SlicesAnswer },
	timeZone: string,
): GroupView {
	const { asOf, slice, items, epics, repositoryWeb } = answer;
	const times = new TimeText(timeZone, asOf);
	const page = {
		project: project.key,
		times,
		kind: SLICE,
		group: slice,
		items,
		links: pathLinksTo(repositoryWeb),
	};
	const pager = new GroupPager(SLICE, project.key, {
		groups: all.slices,
		current: slice.number,
	});
	return new GroupView(page, {
		head: controlledHead(times, { project, asOf, control: pager.render() }),
		descriptionHeading: "What it is",
		labels: SLICE_LABELS,
		columnsClass: "slice-columns",
		table: new GroupWorkItemsTable(
			project.key,
			{ kind: EPIC, groups: epics },
			PILLED_ROWS,
		),
	});
}
