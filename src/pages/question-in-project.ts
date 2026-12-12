import type {
	AllProjectsActivityAnswer,
	AllProjectsQuestionAnswer,
	ProjectOnTimelineAnswer,
} from "./all-projects-activity-answer.ts";

// A question that waits on the page of all projects, beside the project it is
// of.
export type QuestionInProject = {
	readonly question: AllProjectsQuestionAnswer;
	readonly project: ProjectOnTimelineAnswer;
};

// The answer's questions in its order, each beside its project. The address
// reads the questions of the projects it lists, so each question's project
// is among them.
export function questionsInProjects({
	questions,
	projects,
}: AllProjectsActivityAnswer): readonly QuestionInProject[] {
	const byKey = new Map(projects.map((project) => [project.key, project]));
	return questions.map((question) => {
		const project = byKey.get(question.project);
		if (project === undefined) {
			throw new Error(
				`The activity of all projects has question ${question.number} of the project ${question.project}, which it does not list among its projects.`,
			);
		}
		return { question, project };
	});
}
