import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { text } from "../api/fields.ts";
import type { WorkItemDetail } from "./answers.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

export class DefectTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			title: text,
			description: z.string(),
		};
		server.registerTool(
			"defect",
			{ description: "File a defect without claiming it.", inputSchema },
			(defect) =>
				answers.answer(async (api) => {
					const { item } = await api.post<WorkItemDetail>(["items"], {
						...defect,
						kind: "defect",
					});
					return `Filed defect ${item.id}.`;
				}),
		);
	}
}
