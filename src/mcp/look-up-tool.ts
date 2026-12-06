import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
	text,
	workItemId,
	workItemKind,
	workItemStatus,
} from "../api/fields.ts";
import type { SearchAnswer, WorkItemDetail } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
import { writeMatches } from "./search-text.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";
import { writeDetail } from "./work-item-text.ts";

const NAME = "look_up";

const ITEM_OR_TEXT =
	"Give `item` to read a work item, or `text` to search, and not both.";

const NARROWING_WITH_TEXT =
	"`kind` and `status` narrow a search: give them with `text`.";

type LookUp = {
	readonly session: number;
	readonly item?: string;
	readonly text?: string;
	readonly kind?: string;
	readonly status?: string;
};

type LookUpByText = LookUp & { readonly text: string };

export class LookUpTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			item: workItemId
				.optional()
				.describe("Work item id, to read one work item"),
			text: text
				.optional()
				.describe(
					"Words to search for, in place of item: finds the work items, notes and handoffs with a line that holds every word",
				),
			kind: workItemKind
				.optional()
				.describe("With text: only work items of this kind"),
			status: workItemStatus
				.optional()
				.describe("With text: only work items of this status"),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Read a work item's detail by id, or search the project by text.",
				inputSchema,
			},
			(lookUp) =>
				answers.answer(
					{ tool: NAME, session: lookUp.session, input: lookUp },
					(api) => lookUpIn(api, lookUp),
				),
		);
	}
}

// The tool's own refusals come before any call of the API, so they are no
// sign of life of the session.
async function lookUpIn(api: ProjectApi, lookUp: LookUp): Promise<string> {
	const { session, item, text } = lookUp;
	if (item !== undefined && text === undefined) {
		requireNoNarrowing(lookUp);
		return writeDetail(await api.get<WorkItemDetail>(["items", item], session));
	}
	if (text !== undefined && item === undefined) {
		return searchIn(api, { ...lookUp, text });
	}
	throw new RefusalError({ refusal: ITEM_OR_TEXT });
}

function requireNoNarrowing({ kind, status }: LookUp): void {
	if (kind !== undefined || status !== undefined) {
		throw new RefusalError({ refusal: NARROWING_WITH_TEXT });
	}
}

async function searchIn(
	api: ProjectApi,
	{ session, text, kind, status }: LookUpByText,
): Promise<string> {
	const answer = await api.get<SearchAnswer>(["search"], session, {
		text,
		kind,
		status,
	});
	return writeMatches(answer);
}
