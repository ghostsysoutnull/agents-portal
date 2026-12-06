import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { text } from "../api/fields.ts";
import { writeBriefing } from "./briefing-text.ts";
import type { RetrospectiveLines } from "./retrospective-lines.ts";
import type { Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "lead";

export class LeadTool implements Tool {
	readonly #retrospectiveLines: RetrospectiveLines;

	constructor(retrospectiveLines: RetrospectiveLines) {
		this.#retrospectiveLines = retrospectiveLines;
	}

	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			agent: text.describe("Which agent you are"),
			claudeCodeSessionId: text.optional().describe("Claude Code session id"),
		};
		server.registerTool(
			NAME,
			{ description: "Open a session and read the briefing.", inputSchema },
			(lead) =>
				answers.answer({ tool: NAME, input: lead }, async (api) =>
					writeBriefing(await api.lead(lead), this.#retrospectiveLines),
				),
		);
	}
}
