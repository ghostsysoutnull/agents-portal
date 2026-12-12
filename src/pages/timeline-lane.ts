import type { WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { SessionHumanAndContext } from "./session-human-and-context.ts";
import { sessionLink } from "./session-link.ts";
import type {
	TimelineQuestionAnswer,
	TimelineSessionAnswer,
} from "./timeline-answer.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { HappenedRow } from "./timeline-happened-row.ts";
import { laneSpending } from "./timeline-lane-spending.ts";
import { isReporting } from "./timeline-reporting.ts";
import { TimelineRunRow } from "./timeline-run-row.ts";
import { workItemLink } from "./work-item-link.ts";

const SESSION_REPORTED = "A run of it reported in the last 15 seconds.";
const SESSION_NOT_REPORTED = "No run of it reported in the last 15 seconds.";

// Writes the words of a question that waits, such as a button that opens it.
export type WaitingWords = (question: number, words: string) => Html;

// Where a lane stands: the project its links lead into, and how it writes the
// words of a question that waits.
export type LanePlace = {
	readonly project: string;
	readonly waitingWords: WaitingWords;
};

// A live session on the timeline: who it is and what it holds, what it did,
// and a row for each of its runs.
export class TimelineLane {
	readonly #ground: TimelineGround;
	readonly #place: LanePlace;
	readonly #happenedRow: HappenedRow;
	readonly #runRow: TimelineRunRow;
	readonly #humanAndContext: SessionHumanAndContext;

	constructor(ground: TimelineGround, place: LanePlace) {
		this.#ground = ground;
		this.#place = place;
		this.#happenedRow = new HappenedRow(ground);
		this.#runRow = new TimelineRunRow(ground);
		this.#humanAndContext = new SessionHumanAndContext(ground.times);
	}

	// A session that holds nothing is quiet, unless its handoff has started.
	render(lane: TimelineSessionAnswer): Html {
		const isQuiet =
			lane.item === undefined && lane.handoffStartedAt === undefined;
		return html`<div class="tl-lane${isQuiet ? " tl-quiet" : ""}">
${this.#head(lane)}
${this.#happenedRow.render(lane)}
${lane.runs.map(
	(run) => html`${this.#runRow.render(run)}
`,
)}</div>`;
	}

	#head(lane: TimelineSessionAnswer): Html {
		const { session, item, heldSince, runs, spending } = lane;
		const you = this.#humanAndContext.laneYou(lane.humanSpokeAt);
		const context = this.#humanAndContext.laneContext(lane.context);
		const { scale, times } = this.#ground;
		const { project } = this.#place;
		const reports = runs.some((run) => isReporting(run, scale));
		const pulse = reports
			? html`<span class="tl-pulse tl-reporting" title="${SESSION_REPORTED}"></span>`
			: html`<span class="tl-pulse" title="${SESSION_NOT_REPORTED}"></span>`;
		const name = sessionLink(project, session, `Session ${session.number}`);
		const handingOff = this.#findHandingOff(lane.handoffStartedAt);
		if (item === undefined || heldSince === undefined) {
			const inPlaceOfItem =
				handingOff ?? html`<span class="muted">holds nothing</span>`;
			return html`<div class="tl-who">${pulse}<strong>${name}</strong> ${inPlaceOfItem}${this.#waits(lane.questions)}${you}${context}<span class="tl-held"></span>${laneSpending(spending)}</div>`;
		}
		const beforeItem = handingOff === undefined ? html`` : html`${handingOff} `;
		return html`<div class="tl-who">${pulse}<strong>${name}</strong> ${beforeItem}${this.#holds(item)}${this.#waits(lane.questions)}${you}${context}<span class="tl-held muted">held for ${times.elapsedSince(heldSince)}</span>${laneSpending(spending)}</div>`;
	}

	// The words of a session whose handoff has started.
	#findHandingOff(startedAt: string | undefined): Html | undefined {
		if (startedAt === undefined) {
			return undefined;
		}
		const { times } = this.#ground;
		const pointer = `Its handoff started at ${times.timeOfDay(startedAt)}, ${times.ago(startedAt)}.`;
		return html`<span class="tl-title tl-ho-text" title="${pointer}">Handing off started</span>`;
	}

	// A session has at most one question that waits.
	#waits(questions: readonly TimelineQuestionAnswer[]): Html {
		const waiting = questions.find(({ state }) => state === "open");
		if (waiting === undefined) {
			return html``;
		}
		const length = this.#ground.times.elapsedSince(waiting.askedAt);
		const words = `? waits for your answer, for ${length}`;
		return html`<span class="tl-waits">${this.#place.waitingWords(waiting.number, words)}</span>`;
	}

	#holds({ id, kind, title }: WorkItemAnswer): Html {
		return html`${workItemLink(this.#place.project, id)} ${kindMark(kind)} <span class="tl-title">${title}</span>`;
	}
}
