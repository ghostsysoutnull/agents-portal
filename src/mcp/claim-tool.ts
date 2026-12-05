import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { text, workItemId, workItemKind } from "../api/fields.ts";
import type { WorkItemDetail } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";
import { writeDetail } from "./work-item-text.ts";

const NAME = "claim";

const newItemOnly = "For a new work item";

type Claim = {
	readonly session: number;
	readonly item?: string;
	readonly kind?: string;
	readonly title?: string;
	readonly description?: string;
};

export class ClaimTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			item: workItemId.optional().describe("Work item id"),
			kind: workItemKind.optional().describe(newItemOnly),
			title: text.optional().describe(newItemOnly),
			description: z.string().optional().describe(newItemOnly),
		};
		server.registerTool(
			NAME,
			{
				description: "Claim a work item by id, or create one and claim it.",
				inputSchema,
			},
			(claim) =>
				answers.answer(
					{ tool: NAME, session: claim.session, input: claim },
					async (api) => writeDetail(await claimIn(api, claim)),
				),
		);
	}
}

// Without an id, the REST API checks the fields of the new work item.
async function claimIn(
	api: ProjectApi,
	{ item, ...claim }: Claim,
): Promise<WorkItemDetail> {
	if (item === undefined) {
		return api.post(["items"], { ...claim, claim: true });
	}
	return api.post(["items", item, "claim"], { session: claim.session });
}
