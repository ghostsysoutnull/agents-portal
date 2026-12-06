import { chooseModelAndEffort, isMixed } from "./model-choice.ts";
import type { WorkItemsReading, WorkItemTime } from "./work-item-times.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";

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
	items: WorkItemsReading,
	defects: readonly WorkItem[],
): readonly DefectRow[] {
	const { times } = items;
	return defects.map((defect) => {
		const foundAt = times.getCreatedAt(defect.id);
		return {
			id: defect.id,
			title: defect.title,
			status: defect.status,
			foundAt,
			time: times.getOf(defect.id),
			...causeOf(items, defect),
		};
	});
}

type CauseColumns = Pick<
	DefectRow,
	"cause" | "causeTitle" | "causeModel" | "causeEffort" | "causeMixed"
>;

function causeOf(
	{ usage, workItems }: WorkItemsReading,
	{ cause }: WorkItem,
): CauseColumns {
	if (cause === undefined) {
		return {};
	}
	const causeUsage = usage.ofMainRuns(cause);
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
