import type { Projects } from "../record/projects.ts";
import type { Question, Questions } from "../record/questions.ts";
import type { TelegramSwitch } from "../record/telegram-switch.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";

// Telegram's date is in whole seconds, and the record's time is finer.
const DATE_STEP = Temporal.Duration.from({ seconds: 1 });

// A question of the record, with the key of its project.
export type QuestionOfProject = {
	readonly project: string;
	readonly question: Question;
};

export type LookupRecord = {
	readonly projects: Pick<Projects, "getAll">;
	readonly questions: Pick<Questions, "getAll">;
	readonly telegramSwitch: Pick<TelegramSwitch, "onSince">;
};

// Finds in the record the questions that a tap or a message on Telegram
// answers.
export class QuestionLookup {
	readonly #record: LookupRecord;

	constructor(record: LookupRecord) {
		this.#record = record;
	}

	// Undefined for a project or a question the record does not know.
	find({ project, question }: ProjectQuestion): QuestionOfProject | undefined {
		if (!this.#projectKeys().includes(project)) {
			return undefined;
		}
		const found = this.#record.questions.getAll(project)[question - 1];
		return found === undefined ? undefined : { project, question: found };
	}

	// The open questions a message written in the second that starts at the
	// moment may answer, in the order the projects were created and then of
	// their numbers: of the projects whose switch is on and was last turned
	// on no later than the second's start, those asked before its end. A
	// turn on within the second may come after the message, so it does not
	// count.
	findOpenForMessageIn(second: Temporal.Instant): readonly QuestionOfProject[] {
		const askedBefore = second.add(DATE_STEP);
		return this.#projectKeys()
			.filter((project) => this.#hasBeenOnSince(project, second))
			.flatMap((project) => this.#findOpenAskedBefore(project, askedBefore));
	}

	#hasBeenOnSince(project: string, moment: Temporal.Instant): boolean {
		const onSince = this.#record.telegramSwitch.onSince(project);
		return (
			onSince !== undefined && Temporal.Instant.compare(onSince, moment) <= 0
		);
	}

	#findOpenAskedBefore(
		project: string,
		moment: Temporal.Instant,
	): readonly QuestionOfProject[] {
		return this.#record.questions
			.getAll(project)
			.filter(
				({ state, askedAt }) =>
					state === "open" && Temporal.Instant.compare(askedAt, moment) < 0,
			)
			.map((question) => ({ project, question }));
	}

	#projectKeys(): readonly string[] {
		return this.#record.projects.getAll().map(({ key }) => key);
	}
}
