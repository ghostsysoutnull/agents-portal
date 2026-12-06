import type { Context, Hono } from "hono";
import { z } from "zod";
import { UnknownQuestionError } from "../record/unknown-question-error.ts";
import type { ConnectionReader } from "../telegram/telegram-setup.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { readBody } from "./input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { QuestionHold } from "./question-hold.ts";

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

// The waiting address has no field, and ignores one it does not know.
const WaitInput = z.object({});

type QuestionContext = Context<
	PortalEnv,
	"/projects/:project/questions/:number/answer"
>;

type WaitContext = Context<
	PortalEnv,
	"/projects/:project/questions/:number/wait"
>;

export type QuestionAddressesSetup = {
	readonly record: PortalRecord;
	// Read anew at each question, so that a connection made or removed
	// meanwhile needs no restart.
	readonly connectionFile: ConnectionReader;
	readonly hold: QuestionHold;
};

// The addresses where a session asks the human a question, records the
// answer typed at the terminal and waits for the answer, and where a
// project's questions are read.
export class QuestionAddresses {
	readonly #record: PortalRecord;
	readonly #connectionFile: ConnectionReader;
	readonly #hold: QuestionHold;

	constructor({ record, connectionFile, hold }: QuestionAddressesSetup) {
		this.#record = record;
		this.#connectionFile = connectionFile;
		this.#hold = hold;
	}

	addTo(api: Hono<PortalEnv>): void {
		const questions = "/projects/:project/questions";
		api.get(questions, (context) => this.#getAll(context));
		api.post(questions, (context) => this.#ask(context));
		api.post(`${questions}/:number/answer`, (context) => this.#answer(context));
		api.post(`${questions}/:number/wait`, (context) => this.#wait(context));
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

	// The address names no session: the question's session shows its sign of
	// life, and only while its question is open. The question is read before
	// the sign of life, so a session found dead meanwhile comes back with its
	// question closed, which the first read of the hold sees.
	async #wait(context: WaitContext): Promise<Response> {
		await readBody(context, WaitInput);
		const project = this.#record.projects.get(context.req.param("project")).key;
		const number = questionNumberIn(context);
		const readQuestion = () => this.#record.questions.get(project, number);
		const question = readQuestion();
		if (question.state !== "open") {
			return answer(context, { question });
		}
		const { session } = question;
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const held = await this.#hold.whileOpen({
			question,
			readAgain: readQuestion,
			hangUp: context.req.raw.signal,
		});
		return answer(context, { question: held });
	}
}

// A number that is not a whole number from 1 names no question, as one the
// project does not have, and is quoted as given.
function questionNumberIn(context: QuestionContext | WaitContext): number {
	const number = context.req.param("number");
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw new UnknownQuestionError(context.req.param("project"), number);
	}
	return Number(number);
}
