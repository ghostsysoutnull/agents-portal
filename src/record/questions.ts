import type { Claims } from "./claims.ts";
import type { Actor, NewEvent, QuestionAnsweredDetails } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { ProjectReadings } from "./project-readings.ts";
import {
	type QuestionAsked,
	requireAnswerFits,
	requireQuestionFits,
} from "./question-fit.ts";
import { QuestionOfAnotherSessionError } from "./question-of-another-session-error.ts";
import { readQuestions } from "./question-reading.ts";
import type { Sessions } from "./sessions.ts";
import type { TelegramSwitch } from "./telegram-switch.ts";
import { UnknownQuestionError } from "./unknown-question-error.ts";

export type AnswerPlace = QuestionAnsweredDetails["where"];

export type ClosedBecause =
	| "asked-again"
	| "handed-off"
	| "switched-off"
	| "went-on"
	| "found-dead";

export type QuestionClosing = {
	readonly closedBecause: ClosedBecause;
	readonly closedAt: Temporal.Instant;
};

// An answered question has its answer, where and when it was given; a closed
// one has why and when it was closed. The work item is absent when its
// session held none.
export type Question = {
	readonly number: number;
	readonly session: number;
	readonly item?: string;
	readonly text: string;
	readonly options: readonly string[];
	readonly askedAt: Temporal.Instant;
	readonly state: "open" | "answered" | "closed";
	readonly answer?: string;
	readonly where?: AnswerPlace;
	readonly answeredAt?: Temporal.Instant;
	readonly closedBecause?: ClosedBecause;
	readonly closedAt?: Temporal.Instant;
};

export type NewQuestion = QuestionAsked & {
	readonly project: string;
	readonly session: number;
};

export type AskOutcome =
	| { readonly recorded: true; readonly question: Question }
	| { readonly recorded: false; readonly because: "off" | "not-connected" };

// A question that was not open is answered as it holds.
export type AnswerOutcome = {
	readonly recorded: boolean;
	readonly question: Question;
};

export type TerminalAnswer = {
	readonly project: string;
	readonly session: number;
	readonly question: number;
	readonly answer: string;
};

export type TelegramAnswer = Omit<TerminalAnswer, "session">;

type GivenAnswer = {
	readonly project: string;
	readonly answer: string;
	readonly where: AnswerPlace;
	readonly actor: Actor;
};

export type QuestionCollaborators = {
	readonly log: EventLog;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly telegramSwitch: TelegramSwitch;
	readonly readings: ProjectReadings;
};

// The questions a session gives the portal for the human, and their answers.
// Whether a question is still open is worked out from the events.
export class Questions {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #claims: Claims;
	readonly #telegramSwitch: TelegramSwitch;
	readonly #readings: ProjectReadings;

	constructor(collaborators: QuestionCollaborators) {
		this.#log = collaborators.log;
		this.#sessions = collaborators.sessions;
		this.#claims = collaborators.claims;
		this.#telegramSwitch = collaborators.telegramSwitch;
		this.#readings = collaborators.readings;
	}

	// Answers with the question, because the caller has no other way to learn
	// its number. The connection is outside the record, so the caller reads it.
	ask(asking: NewQuestion, connected: boolean): AskOutcome {
		const { project, session } = asking;
		this.#sessions.requireNotEnded(project, session);
		requireQuestionFits(asking);
		if (!this.#telegramSwitch.isOn(project)) {
			return { recorded: false, because: "off" };
		}
		if (!connected) {
			return { recorded: false, because: "not-connected" };
		}
		const number = this.getAll(project).length + 1;
		this.#log.add(this.#askedEvent(asking, number));
		return { recorded: true, question: this.get(project, number) };
	}

	answerAtTerminal({ session, ...given }: TerminalAnswer): AnswerOutcome {
		this.#sessions.requireNotEnded(given.project, session);
		const question = this.get(given.project, given.question);
		if (question.session !== session) {
			throw new QuestionOfAnotherSessionError(
				question.number,
				question.session,
			);
		}
		const actor: Actor = { kind: "session", session };
		return this.#answer(question, { ...given, where: "terminal", actor });
	}

	// The answer is the human's, not the session's: no sign of life of it.
	answerOnTelegram(given: TelegramAnswer): AnswerOutcome {
		const question = this.get(given.project, given.question);
		const actor: Actor = { kind: "api" };
		return this.#answer(question, { ...given, where: "telegram", actor });
	}

	// In the order of their numbers.
	getAll(projectKey: string): readonly Question[] {
		this.#readings.getProject(projectKey);
		return readQuestions(
			this.#log.getEvents(projectKey),
			this.#readings,
			this.#log.now(),
		);
	}

	get(projectKey: string, number: number): Question {
		const question = this.getAll(projectKey)[number - 1];
		if (question === undefined) {
			throw new UnknownQuestionError(projectKey, number);
		}
		return question;
	}

	#answer(question: Question, given: GivenAnswer): AnswerOutcome {
		const { project, answer, where, actor } = given;
		requireAnswerFits(answer);
		if (question.state !== "open") {
			return { recorded: false, question };
		}
		this.#log.add({
			project,
			actor,
			kind: "question-answered",
			details: { question: question.number, answer, where },
		});
		return { recorded: true, question: this.get(project, question.number) };
	}

	#askedEvent(
		{ project, session, text, options }: NewQuestion,
		number: number,
	): NewEvent {
		const item = this.#findHeldBy(project, session);
		return {
			project,
			actor: { kind: "session", session },
			kind: "question-asked",
			details: {
				question: number,
				...(item === undefined ? {} : { item }),
				text,
				options,
			},
		};
	}

	#findHeldBy(project: string, session: number): string | undefined {
		return this.#claims
			.getHeld(project)
			.find((claim) => claim.session === session)?.item;
	}
}
