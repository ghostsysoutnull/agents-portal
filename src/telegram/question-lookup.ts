import type { Projects } from "../record/projects.ts";
import type { Question, Questions } from "../record/questions.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";

// A question of the record, with the key of its project.
export type QuestionOfProject = {
	readonly project: string;
	readonly question: Question;
};

export type LookupRecord = {
	readonly projects: Pick<Projects, "getAll">;
	readonly questions: Pick<Questions, "getAll">;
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

	// The open questions of every project asked before the moment, in the
	// order the projects were created and then of their numbers.
	findOpenAskedBefore(moment: Temporal.Instant): readonly QuestionOfProject[] {
		return this.#projectKeys().flatMap((project) =>
			this.#record.questions
				.getAll(project)
				.filter(
					({ state, askedAt }) =>
						state === "open" && Temporal.Instant.compare(askedAt, moment) < 0,
				)
				.map((question) => ({ project, question })),
		);
	}

	#projectKeys(): readonly string[] {
		return this.#record.projects.getAll().map(({ key }) => key);
	}
}
