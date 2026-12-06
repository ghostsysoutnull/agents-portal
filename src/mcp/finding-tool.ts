import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FindingRecordedAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { writeRecordedOutcome } from "./text.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "finding";

const side = "human, main, or a sub-agent's name";

const run = "The sub-agent's id, from when it was started";

// The rest of its fields are checked by the REST API.
type NewFinding = { readonly session: number };

export class FindingTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			foundBy: z.string().describe(`Who caught it: ${side}`),
			text: z.string().describe("What was wrong, in one line"),
			countsAgainst: z
				.string()
				.optional()
				.describe(`For a fault, whose work it was in: ${side}`),
			rejected: z
				.boolean()
				.optional()
				.describe("True for a finding checked and found not real"),
			forLater: z
				.string()
				.optional()
				.describe(
					"For a remark that is true and about later work: the id of the work item it concerns, which gets it as a note",
				),
			foundByRun: z.string().optional().describe(run),
			countsAgainstRun: z.string().optional().describe(run),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Record a finding on the work item you hold: a fault, or with rejected, a report checked and found not real, or with forLater, a true remark about later work.",
				inputSchema,
			},
			(finding) =>
				answers.answer(
					{ tool: NAME, session: finding.session, input: finding },
					async (api) => recordIn(api, finding),
				),
		);
	}
}

// Such as: Recorded finding 2 on AP-7: fault. Or: Recorded finding 3 on AP-50: for later, noted on AP-33.
async function recordIn(api: ProjectApi, finding: NewFinding): Promise<string> {
	const held = await api.getHeld(finding.session);
	const { finding: recorded } = await api.post<FindingRecordedAnswer>(
		["items", held.id, "finding"],
		finding,
	);
	return `Recorded finding ${recorded.number} on ${held.id}: ${writeRecordedOutcome(recorded)}.`;
}
