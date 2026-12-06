import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type {
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
} from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
import { writeRetrospectives, writeStart } from "./retrospective-text.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "retrospective";

const PATH = ["retrospectives"];

type Action = (api: ProjectApi, session: number) => Promise<string>;

const ACTIONS: ReadonlyMap<string, Action> = new Map<string, Action>([
	[
		"start",
		async (api, session) =>
			writeStart(await api.post<RetrospectiveStartAnswer>(PATH, { session })),
	],
	[
		"read",
		async (api, session) =>
			writeRetrospectives(await api.get<RetrospectivesAnswer>(PATH, session)),
	],
]);

export class RetrospectiveTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			action: z.string().describe("start or read"),
		};
		server.registerTool(
			NAME,
			{ description: "Start, take over or read a retrospective.", inputSchema },
			(call) =>
				answers.answer(
					{ tool: NAME, session: call.session, input: call },
					(api) => actionNamed(call.action)(api, call.session),
				),
		);
	}
}

// An action that is not known is refused before any call of the API.
function actionNamed(name: string): Action {
	const action = ACTIONS.get(name);
	if (action === undefined) {
		throw new RefusalError({
			refusal: `No action "${name}": the actions are ${listActions()}.`,
		});
	}
	return action;
}

// Such as: start and read.
function listActions(): string {
	const names = [...ACTIONS.keys()];
	return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
