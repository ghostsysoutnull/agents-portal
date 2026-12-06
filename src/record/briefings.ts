import type { Claims } from "./claims.ts";
import type { WorkItemKind } from "./event.ts";
import type { Handoff, Handoffs } from "./handoffs.ts";
import { compareTimes } from "./is-before.ts";
import type { Sessions } from "./sessions.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

export type BriefingItem = {
	readonly id: string;
	readonly kind: WorkItemKind;
	readonly title: string;
};

export type BriefingClaim = BriefingItem & { readonly heldBy: number };

export type DeadSession = {
	readonly session: number;
	readonly lastSignOfLife: Temporal.Instant;
	// Present when the session held a work item when it fell silent.
	readonly item?: BriefingItem;
};

export type BriefingCollaborators = {
	readonly workItems: WorkItems;
	readonly claims: Claims;
	readonly handoffs: Handoffs;
	readonly sessions: Sessions;
};

export type Briefing = {
	readonly deadSessions: readonly DeadSession[];
	readonly claims: readonly BriefingClaim[];
	readonly startedItems: readonly BriefingItem[];
	readonly openItems: readonly BriefingItem[];
	readonly openItemsNotShown: number;
	readonly lastHandoff?: Handoff;
};

export type BriefingWithoutOpenWork = Omit<
	Briefing,
	"openItems" | "openItemsNotShown"
>;

const OPEN_ITEMS_SHOWN = 10;

export class Briefings {
	readonly #workItems: WorkItems;
	readonly #claims: Claims;
	readonly #handoffs: Handoffs;
	readonly #sessions: Sessions;

	constructor({
		workItems,
		claims,
		handoffs,
		sessions,
	}: BriefingCollaborators) {
		this.#sessions = sessions;
		this.#workItems = workItems;
		this.#claims = claims;
		this.#handoffs = handoffs;
	}

	get(projectKey: string): Briefing {
		const open = this.#workItems.getOpen(projectKey).map(toBriefingItem);
		return {
			...this.getWithoutOpenWork(projectKey),
			openItems: open.slice(0, OPEN_ITEMS_SHOWN),
			openItemsNotShown: Math.max(0, open.length - OPEN_ITEMS_SHOWN),
		};
	}

	// For a reader that works the open work out on its own.
	getWithoutOpenWork(projectKey: string): BriefingWithoutOpenWork {
		const lastHandoff = this.#handoffs.getAll(projectKey)[0];
		return {
			deadSessions: this.#deadSessions(projectKey, lastHandoff),
			claims: this.#claims.getHeld(projectKey).map((claim) => ({
				...toBriefingItem(this.#workItems.get(claim.item)),
				heldBy: claim.session,
			})),
			startedItems: this.#workItems
				.getAll(projectKey)
				.filter((item) => item.status === "started")
				.map(toBriefingItem),
			...(lastHandoff === undefined ? {} : { lastHandoff }),
		};
	}

	// Only the sessions found dead after the last handoff, which the agent that
	// wrote it did not know of.
	#deadSessions(projectKey: string, lastHandoff?: Handoff): DeadSession[] {
		const lapsed = this.#claims.getLapsed(projectKey);
		return this.#sessions
			.getAll(projectKey)
			.filter(({ state }) => state === "dead")
			.filter(({ lastSignOfLife }) =>
				isAfterHandoff(this.#sessions.foundDeadAt(lastSignOfLife), lastHandoff),
			)
			.map(({ number, lastSignOfLife }) => {
				const heldItem = lapsed.find(({ session }) => session === number)?.item;
				return {
					session: number,
					lastSignOfLife,
					...(heldItem === undefined
						? {}
						: { item: toBriefingItem(this.#workItems.get(heldItem)) }),
				};
			});
	}
}

function isAfterHandoff(time: Temporal.Instant, handoff?: Handoff): boolean {
	return handoff === undefined || compareTimes(time, handoff.at) > 0;
}

export function toBriefingItem({ id, kind, title }: WorkItem): BriefingItem {
	return { id, kind, title };
}
