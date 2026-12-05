import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CameBack } from "../api/came-back.ts";
import { type Logger, stackOf } from "../logging/logger.ts";
import type { Stopwatch } from "../logging/stopwatch.ts";
import { ProjectApi, type RestApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";

// Writes the answer of one tool call from the REST calls it makes.
export type WriteAnswer = (api: ProjectApi) => Promise<string>;

// Which tool was called, by which session, and with what arguments. A lead
// names no session: it opens one.
export type ToolCall = {
	readonly tool: string;
	readonly session?: number;
	readonly input: object;
};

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
// it came back before the call did anything. Each call is measured for its
// session, and logged in one line, with a second only when the measure failed.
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
		const named = { ...call, session };
		const text = answerText(ending, api.findCameBack());
		const fault =
			session === undefined
				? undefined
				: await measure(api, { ...call, session }, text);
		this.#logger.log(this.#callLine(named, ending, stopwatch));
		if (fault !== undefined) {
			this.#logger.log(`${this.#callName(named)}: not measured: ${fault}`);
		}
		return resultOf(text, ending);
	}

	// Such as: tool AP claim, session 4: refused, 5 ms: The work item ...
	#callLine(
		call: ToolCall,
		{ howItEnded, detail }: Ending,
		stopwatch: Stopwatch,
	) {
		const line = `${this.#callName(call)}: ${howItEnded}, ${stopwatch.elapsed()}`;
		return detail === undefined ? line : `${line}: ${detail}`;
	}

	// Such as: tool AP claim, session 4
	#callName({ tool, session }: ToolCall): string {
		const named = session === undefined ? "" : `, session ${session}`;
		return `tool ${this.#project} ${tool}${named}`;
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

// A measure that is refused, such as for a session that does not exist, or
// that fails, changes nothing in the tool's answer. Answers with the fault,
// error and where it came from, for the log.
async function measure(
	api: ProjectApi,
	{ tool, session, input }: ToolCall & { readonly session: number },
	answer: string,
): Promise<string | undefined> {
	try {
		await api.post(["sessions", String(session), "tool-call"], {
			tool,
			inputBytes: bytesOf(JSON.stringify(input)),
			resultBytes: bytesOf(answer),
		});
		return undefined;
	} catch (error) {
		return error instanceof RefusalError ? undefined : stackOf(error);
	}
}

function bytesOf(text: string): number {
	return Buffer.byteLength(text, "utf8");
}

function answerText({ text }: Ending, cameBack: CameBack | undefined): string {
	const lines =
		cameBack === undefined ? [text] : [tellCameBack(cameBack), text];
	return lines.join("\n");
}

function resultOf(text: string, { isError }: Ending): CallToolResult {
	return {
		content: [{ type: "text", text }],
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
