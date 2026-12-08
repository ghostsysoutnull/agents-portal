import { claimTimeCells } from "./claims-table.ts";
import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import type { SessionClaimAnswer } from "./session-answer.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The work items a session held, one row for each claim, oldest first. The
// same work item has two rows when the session claimed it twice. A claim still
// held is counted to the time of the answer.
export class SessionClaimsSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(claims: readonly SessionClaimAnswer[]): Html {
		const heading = countedHeading("Work items held", claims.length);
		if (claims.length === 0) {
			return panel(heading, html`<p class="muted">It held no work item.</p>`);
		}
		return panel(
			heading,
			html`<table>
<thead><tr><th>Work item</th><th>From</th><th>To</th><th>For</th></tr></thead>
<tbody>${claims.map((claim) => this.#row(claim))}</tbody>
</table>`,
		);
	}

	#row(claim: SessionClaimAnswer): Html {
		const { item, title } = claim;
		return html`<tr><td>${workItemLink(this.#project, item)} ${title}</td>${claimTimeCells(this.#times, claim)}</tr>
`;
	}
}
