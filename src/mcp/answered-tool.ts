import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { questionNumber } from "../api/fields.ts";
import type { AnsweredAnswer, QuestionAnswer } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "answered";

type Answered = {
	readonly session: number;
	readonly question: number;
	readonly answer: string;
};

type ClosedBecause = NonNullable<QuestionAnswer["closedBecause"]>;

// What closed a question, as the end of "Question 4 was closed when ...".
const CLOSED_WHEN: Readonly<
	Record<ClosedBecause, (session: number, project: string) => string>
> = {
	"asked-again": (session) => `session ${session} asked again`,
	"handed-off": (session) => `session ${session} handed off`,
	"switched-off": (_session, project) =>
		`Telegram was turned off for ${project}`,
	"went-on": (session) => `session ${session} went on with other work`,
	"found-dead": (session) => `session ${session} was found dead`,
};

const GIVEN_WHERE: Readonly<
	Record<NonNullable<QuestionAnswer["where"]>, string>
> = {
	telegram: "on Telegram",
	terminal: "at the terminal",
};

export class AnsweredTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		const inputSchema = {
			session: sessionField,
			question: questionNumber.describe("The question's number, from ask"),
			answer: z.string().describe("What the human typed, as typed"),
		};
		server.registerTool(
			NAME,
			{
				description:
					"Record the answer the human typed at the terminal to a question you gave the portal with ask.",
				inputSchema,
			},
			(answered) =>
				answers.answer(
					{ tool: NAME, session: answered.session, input: answered },
					async (api) => answerIn(api, answered),
				),
		);
	}
}

async function answerIn(
	api: ProjectApi,
	{ question, ...answered }: Answered,
): Promise<string> {
	const outcome = await api.post<AnsweredAnswer>(
		["questions", String(question), "answer"],
		answered,
	);
	return outcome.recorded
		? `Recorded the answer to question ${question}.`
		: writeNotOpen(outcome.question, api.getProjectKey());
}

// The answer that holds, whole, or why the question was closed.
function writeNotOpen(question: QuestionAnswer, project: string): string {
	const { number, session, answer, where, closedBecause } = question;
	if (answer !== undefined && where !== undefined) {
		return `Question ${number} was answered ${GIVEN_WHERE[where]} already. Tell the human, and ask again if the two differ. The answer that holds:\n${answer}`;
	}
	if (closedBecause !== undefined) {
		return `Question ${number} was closed when ${CLOSED_WHEN[closedBecause](session, project)}.`;
	}
	throw new Error(
		`Question ${number} is open, yet its answer was not recorded.`,
	);
}
