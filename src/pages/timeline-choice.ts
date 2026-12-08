// The windows of the timeline, as the text of the address's `minutes`.
export const TIMELINE_MINUTES = ["2", "5", "10", "30"] as const;

export type TimelineMinutes = (typeof TIMELINE_MINUTES)[number];

export const DEFAULT_TIMELINE_MINUTES: TimelineMinutes = "2";

// What the human chose on the two switches of the panel, which the page's
// address holds: the window, and whether each run's model and effort are
// written.
export type TimelineChoice = {
	readonly minutes: TimelineMinutes;
	readonly modelsHidden: boolean;
};

// A `minutes` that is none of the windows is the default: the page the human
// keeps open must not turn into a refusal. `models` hides the text only when it
// is "hidden".
export function timelineChoiceOf(
	minutes: string | undefined,
	models: string | undefined,
): TimelineChoice {
	return {
		minutes:
			TIMELINE_MINUTES.find((window) => window === minutes) ??
			DEFAULT_TIMELINE_MINUTES,
		modelsHidden: models === "hidden",
	};
}
