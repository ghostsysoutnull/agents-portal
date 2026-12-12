import type { ActivityEntry, WorkItemKind } from "./activity-answer.ts";
import type { CommitState } from "./commit-answer.ts";
import type { GroupCounts, GroupState } from "./group-answer.ts";
import { Html, html } from "./html.ts";
import type { WorkItemStatus } from "./item-answer.ts";
import type { SessionAnswer } from "./project-answer.ts";
import { countText } from "./tokens-figure.ts";

// The marks of the pages: a word in a small rounded box, in the colour of what
// it says. The page's styles give each colour its value.

type MarkColour = "grey" | "blue" | "red" | "violet" | "amber" | "green";

type Mark = { readonly word: string; readonly colour: MarkColour };

const KIND_COLOURS: Readonly<Record<WorkItemKind, MarkColour>> = {
	feature: "blue",
	defect: "red",
	task: "violet",
};

const STATUS_COLOURS: Readonly<Record<WorkItemStatus, MarkColour>> = {
	open: "grey",
	started: "amber",
	done: "green",
	archived: "grey",
};

// A slice's state is one of the first three, an epic's one of open, under way
// and all done, and either may be archived, grey as an archived work item.
const GROUP_STATE_MARKS: Readonly<Record<GroupState, Mark>> = {
	open: { word: "open", colour: "grey" },
	"under-way": { word: "under way", colour: "blue" },
	"to-be-checked": { word: "to be checked", colour: "amber" },
	"all-done": { word: "all done", colour: "green" },
	archived: { word: "archived", colour: STATUS_COLOURS.archived },
};

const SESSION_END_MARKS: Readonly<Record<SessionAnswer["state"], Mark>> = {
	live: { word: "live", colour: "green" },
	ended: { word: "handed off", colour: "grey" },
	dead: { word: "found dead", colour: "red" },
};

const DEFECT: Mark = { word: "defect", colour: "red" };
const FINDING: Mark = { word: "finding", colour: "red" };
const SUB_AGENT: Mark = { word: "sub-agent", colour: "blue" };
const SESSION: Mark = { word: "session", colour: "grey" };
const CHANGE: Mark = { word: "change", colour: "grey" };
const COMMIT: Mark = { word: "commit", colour: "violet" };
const QUESTION: Mark = { word: "question", colour: "amber" };

const WHAT_HAPPENED_MARKS: Readonly<Record<ActivityEntry["what"], Mark>> = {
	"item-finished": { word: "done", colour: "green" },
	"item-claimed": { word: "claimed", colour: "amber" },
	"defect-filed": DEFECT,
	"cause-recorded": DEFECT,
	"finding-recorded": FINDING,
	"finding-rejected": FINDING,
	"finding-withdrawn": FINDING,
	"sub-agent-started": SUB_AGENT,
	"sub-agent-finished": SUB_AGENT,
	"session-took-lead": SESSION,
	"session-handed-off": SESSION,
	"session-found-dead": SESSION,
	"session-came-back": SESSION,
	"item-created": CHANGE,
	"item-released": CHANGE,
	"item-edited": CHANGE,
	"item-placed": CHANGE,
	"item-placed-in-epic": CHANGE,
	"item-archived": CHANGE,
	"item-restored": CHANGE,
	"note-added": CHANGE,
	"slice-created": CHANGE,
	"slice-edited": CHANGE,
	"slices-ordered": CHANGE,
	"slice-archived": CHANGE,
	"slice-restored": CHANGE,
	"order-set": CHANGE,
	"epic-created": CHANGE,
	"epic-edited": CHANGE,
	"epic-archived": CHANGE,
	"epic-restored": CHANGE,
	"commit-recorded": COMMIT,
	"commits-arrived-pushed": COMMIT,
	"push-recorded": { word: "push", colour: "violet" },
	"telegram-switched": CHANGE,
	"findings-sorted": CHANGE,
	"suggestion-made": CHANGE,
	"suggestion-state-set": CHANGE,
	"kind-created": CHANGE,
	"clone-located": CHANGE,
	"worktree-made": CHANGE,
	"worktree-brought-up-to-date": CHANGE,
	"worktree-removed": CHANGE,
	"question-asked": QUESTION,
	"question-answered": QUESTION,
	"message-sent": { word: "message", colour: "amber" },
};

// A commit no longer on a branch has no mark: the Item page folds it away.
export type OnBranchState = Exclude<CommitState, "on-no-branch">;

const COMMIT_STATE_MARKS: Readonly<Record<OnBranchState, Mark>> = {
	pushed: { word: "pushed", colour: "green" },
	"not-pushed": { word: "not pushed", colour: "amber" },
};

// How Telegram stands for a project, as the Activity page's line says it.
export type TelegramState = "off" | "on" | "not-reached" | "not-connected";

const TELEGRAM_MARKS: Readonly<Record<TelegramState, Mark>> = {
	off: { word: "Telegram off", colour: "grey" },
	on: { word: "Telegram on", colour: "blue" },
	"not-reached": { word: "Telegram not reached", colour: "red" },
	"not-connected": { word: "Telegram not connected", colour: "amber" },
};

const PAPER_PLANE = new Html(
	'<svg class="plane" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 10.6 22.5 2l-4.2 19.3c-.2.9-1.2 1.3-2 .8l-5.7-4.1-2.9 2.8c-.4.4-1 .1-1-.4v-4.3L18 5.6 5.5 14.1 1.7 12.6c-.9-.3-.9-1.6-.2-2Z"/></svg>',
);

const RUNNING: Mark = { word: "running", colour: "green" };

const MAIN_FOLDER: Mark = { word: "main folder", colour: "blue" };
const NO_BRANCH: Mark = { word: "no branch", colour: "grey" };
const CAN_BE_REMOVED: Mark = { word: "can be removed", colour: "green" };

// Any other name, "human" and "sub-agent" included, is grey.
const WHO_COLOURS: ReadonlyMap<string, MarkColour> = new Map([
	["main", "violet"],
	["developer", "blue"],
	["reviewer", "amber"],
	["tester", "green"],
]);

export function kindMark(kind: WorkItemKind): Html {
	return markOf({ word: kind, colour: KIND_COLOURS[kind] });
}

export function statusMark(status: WorkItemStatus): Html {
	return markOf({ word: status, colour: STATUS_COLOURS[status] });
}

// The state of a slice or of an epic.
export function groupStateMark(state: GroupState): Html {
	return markOf(GROUP_STATE_MARKS[state]);
}

// How a session ended: live, handed off or found dead.
export function sessionEndMark(state: SessionAnswer["state"]): Html {
	return markOf(SESSION_END_MARKS[state]);
}

// What happened, at the start of a line of the feed.
export function whatHappenedMark(what: ActivityEntry["what"]): Html {
	return markOf(WHAT_HAPPENED_MARKS[what]);
}

// The colour of the mark that says what happened, which the feed's line takes
// for the strip at its left.
export function whatHappenedColour(what: ActivityEntry["what"]): MarkColour {
	return WHAT_HAPPENED_MARKS[what].colour;
}

// A paper plane and the words, in the colour of how Telegram stands.
export function telegramMark(state: TelegramState): Html {
	const { word, colour } = TELEGRAM_MARKS[state];
	return html`<span class="mark ${colour} tg-mark">${PAPER_PLANE}${word}</span>`;
}

export function commitStateMark(state: OnBranchState): Html {
	return markOf(COMMIT_STATE_MARKS[state]);
}

// A run that has not finished.
export function runningMark(): Html {
	return markOf(RUNNING);
}

// The worktree that is the clone's main folder.
export function mainFolderMark(): Html {
	return markOf(MAIN_FOLDER);
}

// A worktree that is on no branch.
export function noBranchMark(): Html {
	return markOf(NO_BRANCH);
}

// A worktree whose Remove button works.
export function canBeRemovedMark(): Html {
	return markOf(CAN_BE_REMOVED);
}

// Who found a fault, whose work it counts against, or a run, with what the
// pointer shows when there is something.
export function whoMark(name: string, pointerText?: string): Html {
	return markOf({ word: name, colour: whoColour(name) }, pointerText);
}

export function whoColour(name: string): MarkColour {
	return WHO_COLOURS.get(name) ?? "grey";
}

// A count of work items of one status, as a large number over the status, in
// its colour.
export function statusFigure(status: WorkItemStatus, count: number): Html {
	return html`<div class="figure ${STATUS_COLOURS[status]}"><span class="figure-number">${countText(count)}</span> ${status}</div>`;
}

// The counts of open, started and done work items, side by side.
export function progressFigures({ open, started, done }: GroupCounts): Html {
	return html`${statusFigure("open", open)}${statusFigure("started", started)}${statusFigure("done", done)}`;
}

function markOf({ word, colour }: Mark, pointerText?: string): Html {
	const title =
		pointerText === undefined ? html`` : html` title="${pointerText}"`;
	return html`<span class="mark ${colour}"${title}>${word}</span>`;
}
