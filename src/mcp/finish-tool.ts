import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { cause, text } from "../api/fields.ts";
import type { FinishAnswer, SessionAnswer, WorkItemAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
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
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			closingNote: text.optional().describe("A note to leave on it"),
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
					async (api) => writeFinished(await finishIn(api, finish)),
				),
		);
	}
}

async function finishIn(
	api: ProjectApi,
	finish: Finish,
): Promise<WorkItemAnswer> {
	const held = await getHeld(api, finish.session);
	const { item } = await api.post<FinishAnswer>(
		["items", held.id, "finish"],
		finish,
	);
	return item;
}

async function getHeld(
	api: ProjectApi,
	session: number,
): Promise<WorkItemAnswer> {
	const { item } = await api.get<SessionAnswer>(
		["sessions", String(session)],
		session,
	);
	if (item === undefined) {
		throw new RefusalError({
			refusal: `Session ${session} holds no work item: claim one first.`,
		});
	}
	return item;
}
