import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { cause, text } from "../api/fields.ts";
import type { FinishAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import type { RetrospectiveLines } from "./retrospective-lines.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";
import { writeFinished } from "./work-item-text.ts";

const NAME = "finish";

type Finish = {
	readonly session: number;
	readonly closingNote?: string;
	readonly cause?: string;
};

export class FinishTool implements Tool {
	readonly #retrospectiveLines: RetrospectiveLines;

	constructor(retrospectiveLines: RetrospectiveLines) {
		this.#retrospectiveLines = retrospectiveLines;
	}

	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			closingNote: text
				.optional()
				.describe(
					"One line that says what is so now, then the parts `Done:`, `Checked:`, `Design:`, `Left out:`, `More:`.",
				),
			cause: cause
				.optional()
				.describe(
					"For a defect: the id of the work item that caused it, or unknown",
				),
		};
		server.registerTool(
			NAME,
			{ description: "Mark the work item you hold done.", inputSchema },
			(finish) =>
				answers.answer(
					{ tool: NAME, session: finish.session, input: finish },
					async (api) =>
						writeFinished(
							await finishIn(api, finish),
							this.#retrospectiveLines,
						),
				),
		);
	}
}

async function finishIn(
	api: ProjectApi,
	finish: Finish,
): Promise<FinishAnswer> {
	const held = await api.getHeld(finish.session);
	return api.post<FinishAnswer>(["items", held.id, "finish"], finish);
}
