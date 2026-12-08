import type { ProjectIdentity } from "./activity-head.ts";
import type { EpicAnswer, EpicsAnswer } from "./epic-answer.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupPager } from "./group-pager.ts";
import { GroupView } from "./group-view.ts";
import { GroupWorkItemsTable } from "./group-work-items-table.ts";
import { controlledHead } from "./location-head.ts";
import { pathLinksTo } from "./path-links.ts";
import { EPIC_LABELS } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";
import { PILLED_ROWS } from "./work-item-pills.ts";

// The Epic page: one epic and its work items, as of when it was loaded, made
// from what its epic address answers, and from the list of the project's
// epics, which its head's control holds.
export function epicView(
	project: ProjectIdentity,
	{ answer, all }: { readonly answer: EpicAnswer; readonly all: EpicsAnswer },
	timeZone: string,
): GroupView {
	const { asOf, epic, items, slices, repositoryWeb } = answer;
	const times = new TimeText(timeZone, asOf);
	const page = {
		project: project.key,
		times,
		kind: EPIC,
		group: epic,
		items,
		links: pathLinksTo(repositoryWeb),
	};
	const pager = new GroupPager(EPIC, project.key, {
		groups: all.epics,
		current: epic.number,
	});
	return new GroupView(page, {
		head: controlledHead(times, { project, asOf, control: pager.render() }),
		descriptionHeading: "What it is for",
		labels: EPIC_LABELS,
		columnsClass: "epic-columns",
		table: new GroupWorkItemsTable(
			project.key,
			{ kind: SLICE, groups: slices },
			PILLED_ROWS,
		),
	});
}
