import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Logger } from "../logging/logger.ts";
import { ClaimTool } from "./claim-tool.ts";
import { DefectTool } from "./defect-tool.ts";
import { FindingTool } from "./finding-tool.ts";
import { FinishTool } from "./finish-tool.ts";
import { HandoffTool } from "./handoff-tool.ts";
import { LeadTool } from "./lead-tool.ts";
import { LookUpTool } from "./look-up-tool.ts";
import type { RestApi } from "./project-api.ts";
import type { Tool } from "./tool.ts";
import { ToolAnswers } from "./tool-answers.ts";

const SERVER_INFO = { name: "agents-portal", version: "0.1.0" };

const TOOLS: readonly Tool[] = [
	new LeadTool(),
	new ClaimTool(),
	new FinishTool(),
	new DefectTool(),
	new FindingTool(),
	new LookUpTool(),
	new HandoffTool(),
];

// The MCP tools of a project. It keeps nothing between requests: each is
// answered by a server and a transport of its own, with no MCP session.
export class McpEndpoint {
	readonly #api: RestApi;
	readonly #logger: Logger;

	constructor(api: RestApi, logger: Logger) {
		this.#api = api;
		this.#logger = logger;
	}

	async serve(request: Request, project: string): Promise<Response> {
		const server = this.#buildServer(project);
		// Answered as one JSON message, not a stream, since no tool reports
		// progress.
		const transport = new WebStandardStreamableHTTPServerTransport({
			enableJsonResponse: true,
		});
		await server.connect(transport);
		try {
			return await transport.handleRequest(request);
		} finally {
			await server.close();
		}
	}

	#buildServer(project: string): McpServer {
		const server = new McpServer(SERVER_INFO);
		const answers = new ToolAnswers({
			api: this.#api,
			project,
			logger: this.#logger,
		});
		for (const tool of TOOLS) {
			tool.addTo(server, answers);
		}
		return server;
	}
}
