import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { cause, text, workItemId } from "../api/fields.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "handoff";

const section = z
	.string()
	.describe(
		"A list, one entry on each line, each starting with `- `; `- Nothing.` when there is nothing.",
	);

export class HandoffTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			done: section,
			left: section,
			learned: section,
			itemsDone: z
				.array(z.object({ item: workItemId, cause: cause.optional() }))
				.default([])
				.describe("Work items to mark done; a defect with its cause"),
			itemsLeft: z
				.array(z.object({ item: workItemId, text }))
				.default([])
				.describe(
					"A note on each unfinished work item: where it stands, then `Done so far:`, `Next:`, `Watch out:`, `More:`.",
				),
		};
		server.registerTool(
			NAME,
			{
				description: "Record done, left and learned, and end the session.",
				inputSchema,
			},
			(handoff) => {
				const { session, ...sections } = handoff;
				return answers.answer(
					{ tool: NAME, session, input: handoff },
					async (api) => {
						await api.post(["sessions", String(session), "handoff"], sections);
						return `Session ${session} has handed off and ended.`;
					},
				);
			},
		);
	}
}
