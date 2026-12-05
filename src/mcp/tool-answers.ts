import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CameBack } from "../api/came-back.ts";
import { ProjectApi, type RestApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";

// Writes the answer of one tool call from the REST calls it makes.
export type WriteAnswer = (api: ProjectApi) => Promise<string>;

type Written = { readonly text: string; readonly isError: boolean };

// Turns what a tool writes into its answer: plain text, a refusal or a fault
// marked as an error, and one more line for a session that came back.
export class ToolAnswers {
	readonly #api: RestApi;
	readonly #project: string;

	constructor(api: RestApi, project: string) {
		this.#api = api;
		this.#project = project;
	}

	async answer(writeAnswer: WriteAnswer): Promise<CallToolResult> {
		const api = new ProjectApi(this.#api, this.#project);
		const { text, isError } = await write(writeAnswer, api);
		const cameBack = api.findCameBack();
		const lines =
			cameBack === undefined ? [text] : [text, tellCameBack(cameBack)];
		return {
			content: [{ type: "text", text: lines.join("\n") }],
			...(isError ? { isError } : {}),
		};
	}
}

async function write(
	writeAnswer: WriteAnswer,
	api: ProjectApi,
): Promise<Written> {
	try {
		return { text: await writeAnswer(api), isError: false };
	} catch (error) {
		return { text: describeError(error), isError: true };
	}
}

function describeError(error: unknown): string {
	if (error instanceof RefusalError) {
		return error.message;
	}
	const message = error instanceof Error ? error.message : String(error);
	return `The portal failed: ${message.replaceAll("\n", " ")}`;
}

function tellCameBack({ item, regained }: CameBack): string {
	const takenForDead = "This session was taken for dead and is live again";
	if (item === undefined) {
		return `${takenForDead}.`;
	}
	return regained
		? `${takenForDead}: it holds ${item} again.`
		: `${takenForDead}: ${item} was claimed by another session, so it no longer holds it.`;
}
