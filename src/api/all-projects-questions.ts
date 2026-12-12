import type { PortalRecord } from "./portal-record.ts";
import { sessionNamesOf } from "./session-names.ts";
import { waitingQuestionsOf } from "./waiting-questions.ts";

// The questions that wait in the projects given, the one asked first first.
// Each is the entry of its project's activity, with the project's key as its
// first key. The sort keeps the order it is given for two asked at one
// instant: the project given first, then inside one project the lower number.
export function allProjectsQuestionsOf(
	record: PortalRecord,
	projects: readonly string[],
) {
	return projects
		.flatMap((project) => questionsOfProject(record, project))
		.sort((one, other) => Temporal.Instant.compare(one.askedAt, other.askedAt));
}

function questionsOfProject(record: PortalRecord, project: string) {
	const names = sessionNamesOf(record, project);
	return waitingQuestionsOf(record, project).map((question) => ({
		project,
		...names.withSessionName(question),
	}));
}
