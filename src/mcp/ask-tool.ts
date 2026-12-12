import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AskAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "ask";

// The text and the options are checked by the REST API.
type Asking = {
	readonly session: number;
	readonly text: string;
	readonly options?: readonly string[];
};

export class AskTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			text: z
				.string()
				.describe("The question, as you write it at the terminal"),
			options: z
				.array(z.string())
				.optional()
				.describe(
					'Its option labels, such as "Yes" and "No", only when its options are not lines of the text that start with a capital letter and a full stop',
				),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Give the portal a copy of a question for the human: it is recorded, and it reaches the human on Telegram while Telegram is on, with a button for each option line of its text. The human reads the question at the terminal: write it there in full too, with all its parts and options, as the last message of your turn.",
				inputSchema,
			},
			(asking) =>
				answers.answer(
					{ tool: NAME, session: asking.session, input: asking },
					async (api) => askIn(api, asking),
				),
		);
	}
}

async function askIn(api: ProjectApi, asking: Asking): Promise<string> {
	const { question } = await api.post<AskAnswer>(["questions"], asking);
	return `Recorded question ${question.number}. Start the waiting command, then write the question in full at the terminal as the last message of your turn: the human reads it there.`;
}
