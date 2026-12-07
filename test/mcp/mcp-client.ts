import type { Answer, Portal } from "../api/portal.ts";

export const MCP_HEADERS = {
	"content-type": "application/json",
	accept: "application/json, text/event-stream",
};

export type ToolAnswer = { readonly text: string; readonly isError: boolean };

// Calls the MCP tools of a project the way Claude Code does: a JSON-RPC
// message in a POST to the project's address.
export class McpClient {
	readonly #portal: Portal;
	readonly #project: string;

	constructor(portal: Portal, project = "AP") {
		this.#portal = portal;
		this.#project = project;
	}

	async send(message: object): Promise<Answer> {
		return this.#portal.request(`http://127.0.0.1:4270/mcp/${this.#project}`, {
			method: "POST",
			headers: MCP_HEADERS,
			body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...message }),
		});
	}

	async call(tool: string, args: object): Promise<ToolAnswer> {
		const { body } = await this.send({
			method: "tools/call",
			params: { name: tool, arguments: args },
		});
		const [content] = body.result.content;
		return { text: content.text, isError: body.result.isError === true };
	}
}
