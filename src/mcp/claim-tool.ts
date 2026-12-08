import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sessionName, text, workItemId, workItemKind } from "../api/fields.ts";
import type { ClaimedAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";
import { writeDetail } from "./work-item-text.ts";

const NAME = "claim";

const newItemOnly = "For a new work item";

type Claim = {
	readonly session: number;
	readonly sessionName?: string;
	readonly item?: string;
	readonly kind?: string;
	readonly title?: string;
	readonly description?: string;
};

export class ClaimTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			sessionName: sessionName
				.optional()
				.describe(
					"A name for your session, two or three words that say what it works on, given with your first claim and again each time its work moves to another activity, with your next claim or with a claim of the work item you hold.",
				),
			item: workItemId.optional().describe("Work item id"),
			kind: workItemKind.optional().describe(newItemOnly),
			title: text
				.optional()
				.describe(
					"For a new work item: what it is, or for a defect what goes wrong, in a human's words, on one line.",
				),
			description: z
				.string()
				.optional()
				.describe(
					"For a new work item: one line that says what it is, then the parts `You get:`, `Includes:`, `Before it:`, `Left out:`, `More:`; for a defect `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`.",
				),
		};
		server.registerTool(
			NAME,
			{
				description: "Claim a work item by id, or create one and claim it.",
				inputSchema,
			},
			(claim) =>
				answers.answer(
					{ tool: NAME, session: claim.session, input: claim },
					async (api) => writeClaimed(claim.session, await claimIn(api, claim)),
				),
		);
	}
}

// Without an id, the REST API checks the fields of the new work item.
async function claimIn(
	api: ProjectApi,
	{ item, ...claim }: Claim,
): Promise<ClaimedAnswer> {
	if (item === undefined) {
		return api.post(["items"], { ...claim, claim: true });
	}
	const { session, sessionName } = claim;
	return api.post(["items", item, "claim"], { session, sessionName });
}

// The detail, then a line on the session's name.
function writeClaimed(session: number, claimed: ClaimedAnswer): string {
	return [
		writeDetail(claimed),
		writeNameLine(session, claimed.sessionName),
	].join("\n");
}

function writeNameLine(session: number, name: string | undefined): string {
	return name === undefined
		? `Session ${session} has no name yet: pass sessionName with a claim, also with one on the work item you hold.`
		: `Session ${session} is named "${name}".`;
}
