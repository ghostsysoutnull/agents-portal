import type { ActivityAnswer } from "../../src/pages/activity-answer.ts";
import type { ProjectIdentity } from "../../src/pages/activity-head.ts";
import { ActivityView } from "../../src/pages/activity-view.ts";
import type {
	TimelineAnswer,
	TimelineProjectSpendingAnswer,
	TimelineRunAnswer,
	TimelineSessionAnswer,
	TimelineSpendingAnswer,
} from "../../src/pages/timeline-answer.ts";
import type { TimelineChoice } from "../../src/pages/timeline-choice.ts";
import { TimelineSection } from "../../src/pages/timeline-section.ts";

export const DEFAULT_CHOICE: TimelineChoice = {
	minutes: "2",
	modelsHidden: false,
};

// A figure of spending of one model request, with no output tokens.
export function spendingOf(costUsd: number): TimelineSpendingAnswer {
	return { costUsd, outputTokens: 0, requests: 1 };
}

// The project's spending when no model request was made in the window.
export const NO_SPENDING: TimelineProjectSpendingAnswer = {
	now: { costUsd: 0, outputTokens: 0, requests: 0 },
	trace: [],
};

// The timeline of a project with no live session, as of the time given.
export function emptyTimeline(asOf: string): TimelineAnswer {
	return timelineOf([], { asOf });
}

// The Activity page of a project with no live session on its timeline, for
// the tests of what the page shows besides the timeline.
export function activityViewWithoutTimeline(
	project: ProjectIdentity,
	activity: ActivityAnswer,
	timeZone: string,
): ActivityView {
	return new ActivityView(
		project,
		{
			activity,
			timeline: emptyTimeline(activity.asOf),
			chosen: DEFAULT_CHOICE,
		},
		timeZone,
	);
}

export const AS_OF = "2026-12-04T12:00:00Z";

// A timeline answer of the minutes given, as of the time given, with the
// sessions given and the project's spending given.
export function timelineOf(
	sessions: readonly TimelineSessionAnswer[],
	{ minutes = 2, asOf = AS_OF, spending = NO_SPENDING } = {},
): TimelineAnswer {
	const from = Temporal.Instant.from(asOf).subtract({ minutes });
	return {
		asOf,
		minutes,
		from: from.toString(),
		stepSeconds: 5,
		spending,
		sessions,
	};
}

// Session 37, which holds AP-118 since 44 minutes before AS_OF.
export function laneOf(
	changes: Partial<TimelineSessionAnswer> = {},
): TimelineSessionAnswer {
	return {
		session: { number: 37 },
		item: { id: "AP-118", kind: "feature", title: "A tap answers a question" },
		heldSince: "2026-12-04T11:16:00Z",
		runs: [],
		happened: [],
		questions: [],
		...changes,
	};
}

// A main run begun a minute before AS_OF, with no report, no model and no step.
export function runOf(
	changes: Partial<TimelineRunAnswer> = {},
): TimelineRunAnswer {
	return {
		startedAt: "2026-12-04T11:59:00Z",
		models: [],
		steps: [],
		...changes,
	};
}

export function renderedTimeline(
	answer: TimelineAnswer,
	chosen: TimelineChoice = DEFAULT_CHOICE,
	timeZone = "UTC",
): string {
	return new TimelineSection("AP", timeZone).render(answer, chosen).toString();
}

// An element of the panel that has the class given, as the markup writes it.
export type Element = {
	readonly classes: string;
	readonly style: string;
	readonly title: string;
	readonly text: string;
};

// The `left` or the `width` of an element's style, as a number of percent.
export function shareOf(element: Element, property: "left" | "width"): number {
	const found = new RegExp(`${property}:(-?[\\d.]+)%`).exec(element.style);
	return Number(found?.[1]);
}

export function elementsOf(markup: string, className: string): Element[] {
	const pattern =
		/<(?:i|span) class="([^"]*)"(?: style="([^"]*)")?(?: title="([^"]*)")?>([^<]*)/g;
	return [...markup.matchAll(pattern)]
		.filter(([, classes]) => classes?.split(" ").includes(className))
		.map(([, classes = "", style = "", title = "", text = ""]) => ({
			classes,
			style,
			title: title
				.replaceAll("&lt;", "<")
				.replaceAll("&gt;", ">")
				.replaceAll("&quot;", '"')
				.replaceAll("&#39;", "'")
				.replaceAll("&amp;", "&"),
			text,
		}));
}

// The first element of the class given; the test fails when there is none.
export function firstElementOf(markup: string, className: string): Element {
	const [first] = elementsOf(markup, className);
	if (first === undefined) {
		throw new Error(`The markup has no element of the class ${className}.`);
	}
	return first;
}
