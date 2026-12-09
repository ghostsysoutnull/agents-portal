import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { text } from "../api/fields.ts";
import { writeBriefing } from "./briefing-text.ts";
import type { Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "lead";

export class LeadTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			agent: text.describe("Which agent you are"),
			claudeCodeSessionId: text.optional().describe("Claude Code session id"),
			// Any text, even none: what fits a folder is REST's to judge, so that
			// each refusal reaches the agent as the portal's one line.
			folder: z
				.string()
				.optional()
				.describe(
					"The top folder of the repository you work in, as `git rev-parse --show-toplevel` prints it",
				),
		};
		server.registerTool(
			NAME,
			{ description: "Open a session and read the briefing.", inputSchema },
			(lead) =>
				answers.answer({ tool: NAME, input: lead }, async (api) =>
					writeBriefing(await api.lead(lead)),
				),
		);
	}
}
