import type { WorkItemKind } from "./event.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

export type BriefingItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
};

export type Briefing = {
	readonly startedItems: readonly BriefingItem[];
	readonly openItems: readonly BriefingItem[];
	readonly openItemsNotShown: number;
};

const OPEN_ITEMS_SHOWN = 10;

export class Briefings {
	readonly #workItems: WorkItems;

	constructor(workItems: WorkItems) {
		this.#workItems = workItems;
	}

	get(projectKey: string): Briefing {
		const workItems = this.#workItems.getAll(projectKey);
		const open = workItems.filter((item) => item.status === "open");
		return {
			startedItems: workItems
				.filter((item) => item.status === "started")
				.map(toBriefingItem),
			openItems: open.slice(0, OPEN_ITEMS_SHOWN).map(toBriefingItem),
			openItemsNotShown: Math.max(0, open.length - OPEN_ITEMS_SHOWN),
		};
	}
}

function toBriefingItem({ id, kind, title }: WorkItem): BriefingItem {
	return { id, kind, title };
}
