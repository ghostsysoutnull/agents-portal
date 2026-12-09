import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { sessionLink } from "./session-link.ts";
import { workItemLink } from "./work-item-link.ts";
import type {
	SessionAtWorkAnswer,
	WorktreeAnswer,
} from "./worktrees-answer.ts";

// The cell of the live sessions that work in a worktree, each linked to its
// page with the work item it holds under it, then the command that starts
// one there when the answer has it.
export class SessionsAtWorkCell {
	readonly #project: string;

	constructor(project: string) {
		this.#project = project;
	}

	render({ sessions, startCommand }: WorktreeAnswer): Html {
		const named =
			sessions.length === 0
				? html`<span class="muted">no live session</span>`
				: sessions.map((session) => this.#session(session));
		return html`<td>${named}${startLine(startCommand)}</td>`;
	}

	#session(session: SessionAtWorkAnswer): Html {
		const link = sessionLink(this.#project, session, String(session.number));
		return html`<div>${link}${this.#held(session.item)}</div>`;
	}

	#held(item: SessionAtWorkAnswer["item"]): Html {
		if (item === undefined) {
			return html`<div class="small muted">holds nothing</div>`;
		}
		const { id, kind, title } = item;
		return html`<div class="small">${workItemLink(this.#project, id)} ${kindMark(kind)} ${title}</div>`;
	}
}

function startLine(startCommand: string | undefined): Html {
	return startCommand === undefined
		? html``
		: html`<span class="start small muted">Start one: <code>${startCommand}</code></span>`;
}
