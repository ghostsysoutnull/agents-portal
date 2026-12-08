import type { ProjectIdentity } from "./activity-head.ts";
import { HandoffCard } from "./handoff-card.ts";
import { type Html, html, plainTextOf } from "./html.ts";
import { controlledHead } from "./location-head.ts";
import { sessionEndMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import { pathLinksTo } from "./path-links.ts";
import type { SessionDetailAnswer } from "./session-answer.ts";
import { SessionClaimsSection } from "./session-claims-section.ts";
import { sessionHeadWords } from "./session-link.ts";
import { SessionRunsTable } from "./session-runs-table.ts";
import { sessionTimeSection } from "./session-time-section.ts";
import { TimeText } from "./time-text.ts";
import { workItemLabel } from "./work-item-label.ts";

const NO_HANDOFF_YET = "No handoff yet.";
const NO_HANDOFF_FOUND_DEAD = "No handoff: it was found dead.";

// The Session page: everything about one session, as of when it was loaded,
// made from what its session address answers.
export class SessionView {
	readonly #identity: ProjectIdentity;
	readonly #answer: SessionDetailAnswer;
	readonly #times: TimeText;

	constructor(
		identity: ProjectIdentity,
		answer: SessionDetailAnswer,
		timeZone: string,
	) {
		this.#identity = identity;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({
			title: plainTextOf(sessionHeadWords(this.#answer.session)),
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const answer = this.#answer;
		const project = this.#identity.key;
		return html`${this.#head()}
${this.#subject()}
${this.#standing()}
${new SessionClaimsSection(this.#times, project).render(answer.claims)}
${this.#runs()}
${sessionTimeSection(answer)}
${this.#handoff()}`;
	}

	#head(): Html {
		const { number } = this.#answer.session;
		return controlledHead(this.#times, {
			project: this.#identity,
			asOf: this.#answer.asOf,
			control: html`<span class="where">Session ${number}</span>`,
		});
	}

	// Its number, name and agent, and on the right how it stands.
	#subject(): Html {
		const { session } = this.#answer;
		return html`<div class="subject"><h2 class="subject-title">${sessionHeadWords(session)} <span class="muted">${session.agent}</span></h2><div class="subject-state">${sessionEndMark(session.state)}</div></div>`;
	}

	// When it started; its last sign of life, when it was last seen or when it
	// handed off, by how it stands; each name it gave itself; and the work item
	// it holds now.
	#standing(): Html {
		const { session, item } = this.#answer;
		const held =
			item === undefined
				? html``
				: html`
<p>Holds ${workItemLabel(this.#identity.key, item)}</p>`;
		return html`<p>Started at ${this.#clock(session.startedAt)}. ${this.#lastSeen()}${this.#namings()}</p>${held}`;
	}

	// Such as "Named itself "session names" at 09:02:44.", oldest first. Only
	// the name stays on one line, and is amber.
	#namings(): Html[] {
		return this.#answer.namings.map(
			({ name, at }) =>
				html` Named itself <span class="s-name">${`"${name}"`}</span> at ${this.#clock(at)}.`,
		);
	}

	#lastSeen(): Html {
		const { session } = this.#answer;
		switch (session.state) {
			case "live":
				return html`Last sign of life at ${this.#clock(session.lastSignOfLife)}, ${this.#times.ago(session.lastSignOfLife)}.`;
			case "dead":
				return html`Last seen at ${this.#clock(session.lastSignOfLife)}, ${this.#times.ago(session.lastSignOfLife)}.`;
			case "ended":
				return html`Handed off at ${this.#clock(session.endedAt)}.`;
		}
	}

	#runs(): Html {
		const { session, runs } = this.#answer;
		const deadSince =
			session.state === "dead" ? session.lastSignOfLife : undefined;
		return panel(
			html`Runs`,
			new SessionRunsTable(this.#times).render(runs, deadSince),
		);
	}

	#handoff(): Html {
		const { handoff, session } = this.#answer;
		if (handoff === undefined) {
			const line =
				session.state === "dead" ? NO_HANDOFF_FOUND_DEAD : NO_HANDOFF_YET;
			return panel(html`Handoff`, html`<p class="muted">${line}</p>`);
		}
		const card = new HandoffCard(
			this.#times,
			this.#identity.key,
			pathLinksTo(undefined),
		);
		return panel(
			html`Handoff`,
			card.render({ ...handoff, sessionName: session.name }),
		);
	}

	#clock(time: string): Html {
		return html`<span class="time">${this.#times.clockTime(time)}</span>`;
	}
}
