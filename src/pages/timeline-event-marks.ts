export type EventMark = {
	readonly sign: string;
	readonly word: string;
	readonly colour: string;
};

const OTHER_EVENT: EventMark = { sign: "·", word: "change", colour: "grey" };

const CLAIMED: EventMark = { sign: "▶", word: "claimed", colour: "amber" };
const DONE: EventMark = { sign: "✓", word: "done", colour: "green" };
const FINDING: EventMark = { sign: "◆", word: "finding", colour: "red" };
const DEFECT: EventMark = { sign: "▲", word: "defect", colour: "red" };
const COMMIT: EventMark = { sign: "●", word: "commit", colour: "violet" };
const NOTE: EventMark = { sign: "✎", word: "note", colour: "grey" };

// Not an entry of the feed: the lane's `handoffStartedAt`.
export const HANDOFF_STARTED: EventMark = {
	sign: "⇥",
	word: "started its handoff",
	colour: "teal",
};

const EVENT_MARKS: ReadonlyMap<string, EventMark> = new Map([
	["item-claimed", CLAIMED],
	["item-finished", DONE],
	["finding-recorded", FINDING],
	["finding-rejected", { sign: "◇", word: "finding rejected", colour: "red" }],
	[
		"finding-withdrawn",
		{ sign: "◇", word: "finding withdrawn", colour: "red" },
	],
	["defect-filed", DEFECT],
	["cause-recorded", { ...DEFECT, word: "cause of a defect" }],
	["commit-recorded", COMMIT],
	["note-added", NOTE],
	["session-took-lead", { sign: "○", word: "took the lead", colour: "grey" }],
	["session-came-back", { sign: "○", word: "came back", colour: "grey" }],
]);

// The signs the legend names, in its order.
export const LEGEND_MARKS: readonly EventMark[] = [
	CLAIMED,
	DONE,
	FINDING,
	DEFECT,
	COMMIT,
	NOTE,
	{ ...HANDOFF_STARTED, word: "its handoff started" },
];

// What a kind of entry looks like on the timeline: its sign, the feed's word
// for it and the feed's colour. Any other kind is a change.
export function eventMarkOf(what: string): EventMark {
	return EVENT_MARKS.get(what) ?? OTHER_EVENT;
}
