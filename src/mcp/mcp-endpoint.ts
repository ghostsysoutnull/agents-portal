import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Logger } from "../logging/logger.ts";
import { AnsweredTool } from "./answered-tool.ts";
import { AskTool } from "./ask-tool.ts";
import { ClaimTool } from "./claim-tool.ts";
import { DefectTool } from "./defect-tool.ts";
import { FindingTool } from "./finding-tool.ts";
import { FinishTool } from "./finish-tool.ts";
import { HandoffTool } from "./handoff-tool.ts";
import { LeadTool } from "./lead-tool.ts";
import { LookUpTool } from "./look-up-tool.ts";
import type { RestApi } from "./project-api.ts";
import {
	RETROSPECTIVE_LINES_LEFT_OUT,
	RETROSPECTIVE_LINES_WRITTEN,
	type RetrospectiveLines,
} from "./retrospective-lines.ts";
import { RetrospectiveTool } from "./retrospective-tool.ts";
import type { Tool } from "./tool.ts";
import { ToolAnswers } from "./tool-answers.ts";

const SERVER_INFO = { name: "agents-portal", version: "0.1.0" };

// The rules for every text, given once to an agent when it connects. The
// fields that take a text name their own labels.
const INSTRUCTIONS = [
	"A human reads what you write here on a page: titles, descriptions, notes and handoffs.",
	'- Write for the human first. Paths, commits and names in the code come last, under "More:".',
	"- A description, a closing note and a longer note start with one line that says the whole thing. Then come labelled parts, each on its own line with its label and a colon, after a blank line. The field's description names the labels.",
	"- Leave out a part with nothing to say. A part with several things is a list.",
	'- A list has one entry on each line, each starting with "- " and one sentence long.',
	'- Name a work item with what it is, such as "AP-21, the Item page". An id alone tells a human nothing.',
	"- Plain text only: no headings, no bold, no tables.",
	"The /lead and /handoff skills have the shapes in full.",
].join("\n");

export type McpEndpointSetup = {
	readonly api: RestApi;
	readonly logger: Logger;
	// Present, the text of finish and of the briefing tell of a retrospective.
	readonly retrospectiveLines?: true;
};

function toolsWith(retrospectiveLines: RetrospectiveLines): readonly Tool[] {
	return [
		new LeadTool(retrospectiveLines),
		new ClaimTool(),
		new FinishTool(retrospectiveLines),
		new DefectTool(),
		new FindingTool(),
		new LookUpTool(),
		new AskTool(),
		new AnsweredTool(),
		new HandoffTool(),
		new RetrospectiveTool(),
	];
}

// The MCP tools of a project. It keeps nothing between requests: each is
// answered by a server and a transport of its own, with no MCP session.
export class McpEndpoint {
	readonly #api: RestApi;
	readonly #logger: Logger;
	readonly #tools: readonly Tool[];

	constructor({ api, logger, retrospectiveLines }: McpEndpointSetup) {
		this.#api = api;
		this.#logger = logger;
		this.#tools = toolsWith(
			retrospectiveLines === true
				? RETROSPECTIVE_LINES_WRITTEN
				: RETROSPECTIVE_LINES_LEFT_OUT,
		);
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
		const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
		const answers = new ToolAnswers({
			api: this.#api,
			project,
			logger: this.#logger,
		});
		for (const tool of this.#tools) {
			tool.addTo(server, answers);
		}
		return server;
	}
}
