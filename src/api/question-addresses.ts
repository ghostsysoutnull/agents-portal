import type { Context, Hono } from "hono";
import { z } from "zod";
import { UnknownQuestionError } from "../record/unknown-question-error.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber, WHOLE_NUMBER_FROM_ONE } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import type { QuestionHold } from "./question-hold.ts";
import { sessionNamesOf } from "./session-names.ts";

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

// The page's answer names no session.
const PageAnswerInput = z.object({ answer: z.string() });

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

type PageAnswerContext = Context<
	PortalEnv,
	"/projects/:project/questions/:number/answer-on-page"
>;

export type QuestionAddressesSetup = {
	readonly record: PortalRecord;
	readonly hold: QuestionHold;
};

// The addresses where a session asks the human a question, records the
// answer typed at the terminal and waits for the answer, where the human
// answers on the Activity page, and where a project's questions are read.
export class QuestionAddresses {
	readonly #record: PortalRecord;
	readonly #hold: QuestionHold;

	constructor({ record, hold }: QuestionAddressesSetup) {
		this.#record = record;
		this.#hold = hold;
	}

	addTo(api: Hono<PortalEnv>): void {
		const questions = "/projects/:project/questions";
		api.get(questions, (context) => this.#getAll(context));
		api.post(questions, takes({ body: NewQuestionInput }), (context) =>
			this.#ask(context),
		);
		api.post(
			`${questions}/:number/answer`,
			takes({ body: AnswerInput }),
			(context) => this.#answer(context),
		);
		api.post(
			`${questions}/:number/wait`,
			takes({ body: WaitInput }),
			(context) => this.#wait(context),
		);
		api.post(
			`${questions}/:number/answer-on-page`,
			takes({ body: PageAnswerInput }),
			(context) => this.#answerOnPage(context),
		);
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const names = sessionNamesOf(this.#record, project);
		return answer(context, {
			questions: this.#record.questions
				.getAll(project)
				.map((question) => names.withSessionName(question)),
		});
	}

	async #ask(context: ProjectContext): Promise<Response> {
		const { session, ...asked } = await readBody(context, NewQuestionInput);
		const project = context.req.param("project");
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const question = this.#record.questions.ask({ project, session, ...asked });
		return answer(context, { question });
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

	// The human's answer is no sign of life of the session that asked. The
	// project is read before the number, so an unknown project is refused as
	// such whatever number follows it.
	async #answerOnPage(context: PageAnswerContext): Promise<Response> {
		const { answer: given } = await readBody(context, PageAnswerInput);
		const project = this.#record.projects.get(context.req.param("project")).key;
		const { recorded, question } = this.#record.questions.answerOnPage({
			project,
			question: questionNumberIn(context),
			answer: given,
		});
		const names = sessionNamesOf(this.#record, project);
		return answer(context, {
			recorded,
			question: names.withSessionName(question),
		});
	}
}

// A number that is not a whole number from 1 names no question, as one the
// project does not have, and is quoted as given.
function questionNumberIn(
	context: QuestionContext | WaitContext | PageAnswerContext,
): number {
	const number = context.req.param("number");
	if (!WHOLE_NUMBER_FROM_ONE.test(number)) {
		throw new UnknownQuestionError(context.req.param("project"), number);
	}
	return Number(number);
}
