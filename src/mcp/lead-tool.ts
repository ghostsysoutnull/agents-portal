import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { text } from "../api/fields.ts";
import type { LeadAnswer } from "./answers.ts";
import { writeBriefing } from "./briefing-text.ts";
import type { Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

export class LeadTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			agent: text.describe("Which agent you are"),
			claudeCodeSessionId: text.optional().describe("Claude Code session id"),
		};
		server.registerTool(
			"lead",
			{ description: "Open a session and read the briefing.", inputSchema },
			(lead) =>
				answers.answer(async (api) =>
					writeBriefing(await api.post<LeadAnswer>(["lead"], lead)),
				),
		);
	}
}
