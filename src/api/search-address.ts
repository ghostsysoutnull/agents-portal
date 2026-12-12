import type { Hono } from "hono";
import { z } from "zod";
import { answer } from "./came-back.ts";
import { searchText, workItemKind, workItemStatus } from "./fields.ts";
import { readQuery } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { sessionNamesOf } from "./session-names.ts";

const SearchQuery = z.object({
	text: searchText,
	kind: workItemKind.optional(),
	status: workItemStatus.optional(),
});

// The search by text over a project's work items, notes and handoffs.
export class SearchAddress {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get(
			"/projects/:project/search",
			takes({ query: SearchQuery }),
			(context) => this.#find(context),
		);
	}

	#find(context: ProjectContext): Response {
		const query = readQuery(context, SearchQuery);
		const project = context.req.param("project");
		const { matches, notShown } = this.#record.search.find({
			project,
			...query,
		});
		const names = sessionNamesOf(this.#record, project);
		return answer(context, {
			matches: matches.map((match) =>
				"session" in match ? names.withSessionName(match) : match,
			),
			notShown,
		});
	}
}
