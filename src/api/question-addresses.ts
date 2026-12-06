import type { Context, Hono } from "hono";
import { z } from "zod";
import { UnknownQuestionError } from "../record/unknown-question-error.ts";
import type { ConnectionReader } from "../telegram/telegram-setup.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";

// Only the types are checked here, before the sign of life. What fits a
// question and an answer is the record's to judge, after it.
const NewQuestionInput = z.object({
	session: sessionNumber,
	text: z.string(),
	options: z.array(z.string()).default([]),
});

const AnswerInput = z.object({
	session: sessionNumber,
	answer: z.string(),
});

type QuestionContext = Context<
	PortalEnv,
	"/projects/:project/questions/:number/answer"
>;

export type QuestionAddressesSetup = {
	readonly record: PortalRecord;
	// Read anew at each question, so that a connection made or removed
	// meanwhile needs no restart.
	readonly connectionFile: ConnectionReader;
};

// The addresses where a session asks the human a question and records the
// answer typed at the terminal, and where a project's questions are read.
export class QuestionAddresses {
	readonly #record: PortalRecord;
	readonly #connectionFile: ConnectionReader;

	constructor({ record, connectionFile }: QuestionAddressesSetup) {
		this.#record = record;
		this.#connectionFile = connectionFile;
	}

	addTo(api: Hono<PortalEnv>): void {
		const questions = "/projects/:project/questions";
		api.get(questions, (context) => this.#getAll(context));
		api.post(questions, (context) => this.#ask(context));
		api.post(`${questions}/:number/answer`, (context) => this.#answer(context));
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		return answer(context, {
			questions: this.#record.questions.getAll(project),
		});
	}

	async #ask(context: ProjectContext): Promise<Response> {
		const { session, ...asked } = await readBody(context, NewQuestionInput);
		const project = context.req.param("project");
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const isConnected = this.#connectionFile.read().kind === "connected";
		const outcome = this.#record.questions.ask(
			{ project, session, ...asked },
			isConnected,
		);
		return answer(context, outcome);
	}

	async #answer(context: QuestionContext): Promise<Response> {
		const { session, answer: given } = await readBody(context, AnswerInput);
		const project = context.req.param("project");
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const outcome = this.#record.questions.answerAtTerminal({
			project,
			session,
			question: questionNumberIn(context),
			answer: given,
		});
		return answer(context, outcome);
	}
}

// A number that is not a whole number from 1 names no question, as one the
// project does not have, and is quoted as given.
function questionNumberIn(context: QuestionContext): number {
	const number = context.req.param("number");
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw new UnknownQuestionError(context.req.param("project"), number);
	}
	return Number(number);
}
