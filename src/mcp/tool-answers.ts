import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CameBack } from "../api/came-back.ts";
import { type Logger, stackOf } from "../logging/logger.ts";
import type { Stopwatch } from "../logging/stopwatch.ts";
import { ProjectApi, type RestApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";

// Writes the answer of one tool call from the REST calls it makes.
export type WriteAnswer = (api: ProjectApi) => Promise<string>;

// Which tool was called, and by which session. A lead names none: it opens one.
export type ToolCall = { readonly tool: string; readonly session?: number };

export type ToolAnswersSetup = {
	readonly api: RestApi;
	readonly project: string;
	readonly logger: Logger;
};

// How a call ended: its answer, and what its line says after how long it took.
type Ending = {
	readonly text: string;
	readonly isError: boolean;
	readonly howItEnded: "done" | "refused" | "failed";
	readonly detail?: string;
};

// Turns what a tool writes into its answer: plain text, or a refusal or a
// fault marked as an error. A session that came back is told so first, since
// it came back before the call did anything. Each call is logged in one line.
export class ToolAnswers {
	readonly #api: RestApi;
	readonly #project: string;
	readonly #logger: Logger;

	constructor({ api, project, logger }: ToolAnswersSetup) {
		this.#api = api;
		this.#project = project;
		this.#logger = logger;
	}

	async answer(
		call: ToolCall,
		writeAnswer: WriteAnswer,
	): Promise<CallToolResult> {
		const stopwatch = this.#logger.startStopwatch();
		const api = new ProjectApi(this.#api, this.#project);
		const ending = await write(writeAnswer, api);
		const session = call.session ?? api.findOpenedSession();
		this.#logger.log(this.#callLine({ ...call, session }, ending, stopwatch));
		return resultOf(ending, api.findCameBack());
	}

	// Such as: tool AP claim, session 4: refused, 5 ms: The work item ...
	#callLine(
		{ tool, session }: ToolCall,
		{ howItEnded, detail }: Ending,
		stopwatch: Stopwatch,
	): string {
		const named = session === undefined ? "" : `, session ${session}`;
		const line = `tool ${this.#project} ${tool}${named}: ${howItEnded}, ${stopwatch.elapsed()}`;
		return detail === undefined ? line : `${line}: ${detail}`;
	}
}

async function write(
	writeAnswer: WriteAnswer,
	api: ProjectApi,
): Promise<Ending> {
	try {
		return { text: await writeAnswer(api), isError: false, howItEnded: "done" };
	} catch (error) {
		return endingOf(error);
	}
}

function endingOf(error: unknown): Ending {
	if (error instanceof RefusalError) {
		return {
			text: error.message,
			isError: true,
			howItEnded: "refused",
			detail: error.refusal,
		};
	}
	const message = error instanceof Error ? error.message : String(error);
	return {
		text: `The portal failed: ${message.replaceAll("\n", " ")}`,
		isError: true,
		howItEnded: "failed",
		detail: stackOf(error),
	};
}

function resultOf(
	{ text, isError }: Ending,
	cameBack: CameBack | undefined,
): CallToolResult {
	const lines =
		cameBack === undefined ? [text] : [tellCameBack(cameBack), text];
	return {
		content: [{ type: "text", text: lines.join("\n") }],
		...(isError ? { isError } : {}),
	};
}

function tellCameBack({ item, regained }: CameBack): string {
	const takenForDead = "This session was taken for dead and is live again.";
	if (item === undefined) {
		return takenForDead;
	}
	return regained
		? `${takenForDead} Before this call it got its claim on ${item} back.`
		: `${takenForDead} Another session took ${item} meanwhile, so it no longer holds it.`;
}
