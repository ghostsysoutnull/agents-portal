import { chooseModelAndEffort, isMixed } from "./model-choice.ts";
import { getCreatedAt, type WorkItemTime, workItemTimeFrom } from "./times.ts";
import { mainUsageOn } from "./usage-totals.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";
import type { WorkReading } from "./work-reading.ts";

// One defect found, with how long its fix took and, when it has a cause, what
// the cause is and the model and effort that built it.
export type DefectRow = {
	readonly id: string;
	readonly title: string;
	readonly status: WorkItemStatus;
	readonly foundAt: Temporal.Instant;
	readonly time: WorkItemTime;
	readonly cause?: string;
	readonly causeTitle?: string;
	readonly causeModel?: string;
	readonly causeEffort?: string;
	readonly causeMixed?: true;
};

// One row for each defect, in the order given. All the work items are needed
// to name the causes, which may be archived or created before the period.
export function defectRowsOf(
	work: WorkReading,
	defects: readonly WorkItem[],
	workItems: readonly WorkItem[],
): readonly DefectRow[] {
	return defects.map((defect) => {
		const foundAt = getCreatedAt(work.events, defect.id);
		return {
			id: defect.id,
			title: defect.title,
			status: defect.status,
			foundAt,
			time: workItemTimeFrom(work, defect.id, foundAt),
			...causeOf(work, defect, workItems),
		};
	});
}

type CauseColumns = Pick<
	DefectRow,
	"cause" | "causeTitle" | "causeModel" | "causeEffort" | "causeMixed"
>;

function causeOf(
	work: WorkReading,
	{ cause }: WorkItem,
	workItems: readonly WorkItem[],
): CauseColumns {
	if (cause === undefined) {
		return {};
	}
	const causeUsage = mainUsageOn(work.runs, cause);
	const { model, effort } = chooseModelAndEffort(causeUsage);
	const causeItem = workItems.find((workItem) => workItem.id === cause);
	return {
		cause,
		...(causeItem === undefined ? {} : { causeTitle: causeItem.title }),
		...(model === undefined ? {} : { causeModel: model }),
		...(effort === undefined ? {} : { causeEffort: effort }),
		...(isMixed(causeUsage) ? { causeMixed: true as const } : {}),
	};
}
