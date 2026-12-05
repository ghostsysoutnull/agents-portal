import type { Claims } from "./claims.ts";
import type { WorkItemKind } from "./event.ts";
import type { Handoff, Handoffs } from "./handoffs.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

export type BriefingItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
};

export type BriefingClaim = BriefingItem & { readonly heldBy: number };

export type Briefing = {
	readonly claims: readonly BriefingClaim[];
	readonly startedItems: readonly BriefingItem[];
	readonly openItems: readonly BriefingItem[];
	readonly openItemsNotShown: number;
	readonly lastHandoff?: Handoff;
};

const OPEN_ITEMS_SHOWN = 10;

export class Briefings {
	readonly #workItems: WorkItems;
	readonly #claims: Claims;
	readonly #handoffs: Handoffs;

	constructor(workItems: WorkItems, claims: Claims, handoffs: Handoffs) {
		this.#workItems = workItems;
		this.#claims = claims;
		this.#handoffs = handoffs;
	}

	get(projectKey: string): Briefing {
		const workItems = this.#workItems.getAll(projectKey);
		const lastHandoff = this.#handoffs.getAll(projectKey)[0];
		const open = workItems.filter((item) => item.status === "open");
		return {
			claims: this.#claims.getHeld(projectKey).map((claim) => ({
				...toBriefingItem(this.#workItems.get(claim.item)),
				heldBy: claim.session,
			})),
			startedItems: workItems
				.filter((item) => item.status === "started")
				.map(toBriefingItem),
			openItems: open.slice(0, OPEN_ITEMS_SHOWN).map(toBriefingItem),
			openItemsNotShown: Math.max(0, open.length - OPEN_ITEMS_SHOWN),
			...(lastHandoff === undefined ? {} : { lastHandoff }),
		};
	}
}

function toBriefingItem({ id, kind, title }: WorkItem): BriefingItem {
	return { id, kind, title };
}
