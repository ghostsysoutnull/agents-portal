import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TellAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "tell";

// The text is checked by the REST API.
type Telling = {
	readonly session: number;
	readonly text: string;
};

export class TellTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			text: z
				.string()
				.describe("What you tell the human, in one or two sentences"),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Tell the human something that needs no answer: it is recorded, shown on the pages, and reaches the human on Telegram while Telegram is on. Write it at the terminal too.",
				inputSchema,
			},
			(telling) =>
				answers.answer(
					{ tool: NAME, session: telling.session, input: telling },
					async (api) => tellIn(api, telling),
				),
		);
	}
}

async function tellIn(api: ProjectApi, telling: Telling): Promise<string> {
	const { message } = await api.post<TellAnswer>(["messages"], telling);
	return `Recorded message ${message.number}.`;
}
