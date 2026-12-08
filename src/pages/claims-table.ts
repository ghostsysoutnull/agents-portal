import { lengthBetween } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import type { ClaimAnswer } from "./item-answer.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";

// The claims a work item was held under, oldest first. A claim still held is
// counted to the time of the answer.
export class ClaimsTable {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(claims: readonly ClaimAnswer[]): Html {
		return html`<table class="narrow">
<thead><tr><th>Held by</th><th>From</th><th>To</th><th>For</th></tr></thead>
<tbody>${claims.map((claim) => this.#row(claim))}</tbody>
</table>`;
	}

	#row(claim: ClaimAnswer): Html {
		return html`<tr><td>${sessionLink(this.#project, {
			number: claim.session,
			name: claim.sessionName,
		})}</td>${claimTimeCells(this.#times, claim)}</tr>
`;
	}
}

// Where a claim began, where it ended or that it is still held, and how long it
// lasted, as three cells.
export function claimTimeCells(
	times: TimeText,
	{ beganAt, endedAt }: { readonly beganAt: string; readonly endedAt?: string },
): Html {
	const from = times.clockTime(beganAt);
	if (endedAt === undefined) {
		return html`<td class="time">${from}</td><td>still held</td><td class="time">${times.elapsedSince(beganAt)}</td>`;
	}
	return html`<td class="time">${from}</td><td class="time">${times.clockTime(endedAt)}</td><td class="time">${lengthBetween(beganAt, endedAt)}</td>`;
}
