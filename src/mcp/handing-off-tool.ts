import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "handing_off";

export class HandingOffTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		server.registerTool(
			NAME,
			{
				description:
					"Say the session has started its handoff, before you write it.",
				inputSchema: { session: sessionField },
			},
			(input) => {
				const { session } = input;
				return answers.answer({ tool: NAME, session, input }, async (api) => {
					await api.post(["sessions", String(session), "handing-off"], {});
					return `Session ${session} has started its handoff.`;
				});
			},
		);
	}
}
