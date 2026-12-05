import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { text } from "../api/fields.ts";
import type { WorkItemDetail } from "./answers.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "defect";

export class DefectTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			title: text.describe("What goes wrong, in a human's words, on one line."),
			description: z
				.string()
				.describe(
					"One line that says what goes wrong, then the parts `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`.",
				),
		};
		server.registerTool(
			NAME,
			{ description: "File a defect without claiming it.", inputSchema },
			(defect) =>
				answers.answer(
					{ tool: NAME, session: defect.session, input: defect },
					async (api) => {
						const { item } = await api.post<WorkItemDetail>(["items"], {
							...defect,
							kind: "defect",
						});
						return `Filed defect ${item.id}.`;
					},
				),
		);
	}
}
