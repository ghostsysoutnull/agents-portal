import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { workItemId } from "../api/fields.ts";
import type { WorkItemDetail } from "./answers.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";
import { writeDetail } from "./work-item-text.ts";

const NAME = "look_up";

export class LookUpTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			item: workItemId.describe("Work item id"),
		};
		server.registerTool(
			NAME,
			{ description: "Read a work item's detail by id.", inputSchema },
			(lookUp) => {
				const { session, item } = lookUp;
				return answers.answer(
					{ tool: NAME, session, input: lookUp },
					async (api) =>
						writeDetail(
							await api.get<WorkItemDetail>(["items", item], session),
						),
				);
			},
		);
	}
}
