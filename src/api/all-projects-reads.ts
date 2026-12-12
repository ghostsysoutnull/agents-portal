import { feedAndStartedOf } from "./activity-work.ts";
import type { PortalRecord } from "./portal-record.ts";
import { sessionNamesOf } from "./session-names.ts";
import { waitingQuestionsOf } from "./waiting-questions.ts";

// The newest entries of all projects' feeds that the answer gives.
const ALL_PROJECTS_FEED_LENGTH = 20;

// What the activity of all projects answers of the projects given, besides
// their timelines: the questions that wait, the work items a session holds,
// and the newest entries of their feeds. Each is an entry of its project's
// activity, with the project's key as its first key. The sorts keep the
// order they are given for a tie: the project given first, then the order
// inside its project.
export function questionsWorkAndFeedOf(
	record: PortalRecord,
	projects: readonly string[],
) {
	const reads = projects.map((project) => projectReadOf(record, project));
	return {
		questions: reads
			.flatMap(({ questions }) => questions)
			.sort((one, other) =>
				Temporal.Instant.compare(one.askedAt, other.askedAt),
			),
		work: reads.flatMap(({ work }) => work),
		feed: reads
			.flatMap(({ feed }) => feed)
			.sort((one, other) => Temporal.Instant.compare(other.at, one.at))
			.slice(0, ALL_PROJECTS_FEED_LENGTH),
	};
}

// The questions that wait are read once, for the questions and for the
// question a held work item's session waits on, so the two never disagree.
function projectReadOf(record: PortalRecord, project: string) {
	const waiting = waitingQuestionsOf(record, project);
	const names = sessionNamesOf(record, project);
	const { feed, started } = feedAndStartedOf(record, project, {
		waiting,
		names,
	});
	return {
		questions: waiting.map((question) => ({
			project,
			...names.withSessionName(question),
		})),
		work: started
			.filter(({ heldBy }) => heldBy !== undefined)
			.map((workItem) => ({ project, ...workItem })),
		feed: feed.map((entry) => ({ project, ...entry })),
	};
}
