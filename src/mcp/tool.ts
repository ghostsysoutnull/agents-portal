import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sessionNumber } from "../api/fields.ts";
import type { ToolAnswers } from "./tool-answers.ts";

// One MCP tool. Its name and descriptions reach the agent in every session,
// so they are kept short.
export type Tool = {
	addTo(server: McpServer, answers: ToolAnswers): void;
};

export const sessionField = sessionNumber.describe("Your session number");
