import type {
	AllProjectsActivityAnswer,
	ProjectOnTimelineAnswer,
} from "../../src/pages/all-projects-activity-answer.ts";
import { AllProjectsActivityView } from "../../src/pages/all-projects-activity-view.ts";
import type { TimelineChoice } from "../../src/pages/timeline-choice.ts";
import {
	DEFAULT_CHOICE,
	laneOf,
	NO_SPENDING,
	spendingOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The answer of all projects as of AS_OF, of the last 2 minutes, with the
// projects given, no question that waits, no work item held and nothing in
// the feed.
export function answerOf(
	projects: readonly ProjectOnTimelineAnswer[],
	spending = NO_SPENDING,
): AllProjectsActivityAnswer {
	const { sessions: _sessions, ...window } = timelineOf([], { spending });
	return { ...window, projects, questions: [], work: [], feed: [] };
}

// The project AP, of the first colour, with the lanes given.
export function projectOf(
	changes: Partial<ProjectOnTimelineAnswer> = {},
): ProjectOnTimelineAnswer {
	return {
		key: "AP",
		name: "Agents Portal",
		colour: 1,
		spending: spendingOf(0.05),
		sessions: [laneOf()],
		...changes,
	};
}

export function pageOf(
	answer: AllProjectsActivityAnswer,
	chosen: TimelineChoice = DEFAULT_CHOICE,
): string {
	return new AllProjectsActivityView(answer, chosen, "UTC").render().toString();
}
