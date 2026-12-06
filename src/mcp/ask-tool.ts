import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AskAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "ask";

const AT_THE_TERMINAL_ALONE = "ask at the terminal alone.";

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
			text: z.string().describe("The question, as written at the terminal"),
			options: z
				.array(z.string())
				.optional()
				.describe('Its option labels, such as "A" and "B", if any'),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Give the portal the question you have just written at the terminal, with its options when it has lettered ones, so that it reaches the human on Telegram.",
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

// Such as: Recorded question 4.
async function askIn(api: ProjectApi, asking: Asking): Promise<string> {
	const outcome = await api.post<AskAnswer>(["questions"], asking);
	if (outcome.recorded) {
		return `Recorded question ${outcome.question.number}.`;
	}
	return outcome.because === "off"
		? `Telegram is off for ${api.getProjectKey()}: ${AT_THE_TERMINAL_ALONE}`
		: `The portal is not connected to Telegram: ${AT_THE_TERMINAL_ALONE}`;
}
