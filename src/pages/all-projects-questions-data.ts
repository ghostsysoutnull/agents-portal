import type { Html } from "./html.ts";
import { questionsAddress } from "./project-paths.ts";
import type { QuestionInProject } from "./question-in-project.ts";
import type { TimeText } from "./time-text.ts";
import {
	type DialogQuestion,
	WaitingQuestionsData,
	waitingQuestionsElement,
} from "./waiting-questions-data.ts";

// The questions that wait of the Activity page of all projects, for the
// dialog's script. Each is as a project's page has it, with its project, the
// address it is answered at, and the project's name before what the dialog
// says of it.
export class AllProjectsQuestionsData {
	readonly #ofProject: WaitingQuestionsData;

	constructor(times: TimeText) {
		this.#ofProject = new WaitingQuestionsData(times);
	}

	render(questions: readonly QuestionInProject[]): Html {
		return waitingQuestionsElement(
			questions.map((asked) => this.#dialogQuestionOf(asked)),
		);
	}

	#dialogQuestionOf({ question, project }: QuestionInProject): DialogQuestion {
		const ofProject = this.#ofProject.dialogQuestionOf(question);
		return {
			project: project.key,
			questionsAddress: questionsAddress(project.key),
			...ofProject,
			about: `${project.name} · ${ofProject.about}`,
		};
	}
}
