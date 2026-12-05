import { type Html, html } from "./html.ts";
import type { ClaimAnswer } from "./item-answer.ts";
import { lengthBetween } from "./length-text.ts";
import type { TimeText } from "./time-text.ts";

// The claims a work item was held under, oldest first. A claim still held is
// counted to the time of the answer.
export class ClaimsSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(claims: readonly ClaimAnswer[]): Html {
		if (claims.length === 0) {
			return html`<h2>Claims</h2>
<p class="muted">No claims.</p>`;
		}
		return html`<h2>Claims</h2>
<table>
<thead><tr><th>Session</th><th>From</th><th>To</th><th>For</th></tr></thead>
<tbody>${claims.map((claim) => this.#row(claim))}</tbody>
</table>`;
	}

	#row({ session, beganAt, endedAt }: ClaimAnswer): Html {
		const from = this.#times.clockTime(beganAt);
		if (endedAt === undefined) {
			return html`<tr><td>${session}</td><td class="time">${from}</td><td>still held</td><td class="time">${this.#times.elapsedSince(beganAt)}</td></tr>
`;
		}
		return html`<tr><td>${session}</td><td class="time">${from}</td><td class="time">${this.#times.clockTime(endedAt)}</td><td class="time">${lengthBetween(beganAt, endedAt)}</td></tr>
`;
	}
}
