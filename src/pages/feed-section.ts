import type { FeedEntry } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";

// The feed of a project, newest first, one plain sentence for each entry.
export class FeedSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(feed: readonly FeedEntry[]): Html {
		if (feed.length === 0) {
			return html`<h2>Feed</h2>
<p class="muted">Nothing has happened yet.</p>`;
		}
		return html`<h2>Feed</h2>
<table>
<thead><tr><th>Time</th><th>Session</th><th>What happened</th></tr></thead>
<tbody>${feed.map((entry) => this.#row(entry))}</tbody>
</table>`;
	}

	#row(entry: FeedEntry): Html {
		return html`<tr><td class="time">${this.#times.clockTime(entry.at)}</td><td>${entry.session ?? "an API caller"}</td><td>${feedSentence(entry)}</td></tr>
`;
	}
}

function feedSentence(entry: FeedEntry): string {
	switch (entry.what) {
		case "session-took-lead":
			return "took the lead";
		case "session-handed-off":
			return "handed off";
		case "session-found-dead":
			return "was found dead";
		case "session-came-back":
			return "came back";
		case "item-created":
			return `created ${entry.item}`;
		case "defect-filed":
			return `filed the defect ${entry.item}`;
		case "item-claimed":
			return `claimed ${entry.item}`;
		case "item-finished":
			return `finished ${entry.item}`;
		case "note-added":
			return `added a note to ${entry.item}`;
		case "finding-recorded":
			return `recorded a finding on ${entry.item}`;
		case "finding-rejected":
			return `rejected a finding on ${entry.item}`;
		case "finding-withdrawn":
			return `withdrew a finding on ${entry.item}`;
		case "cause-recorded":
			return `recorded ${entry.cause} as the cause of ${entry.item}`;
		case "sub-agent-started":
			return `${aSubAgent(entry.subAgentType)} started`;
		case "sub-agent-finished":
			return `the ${entry.subAgentType} sub-agent finished`;
	}
}

// Such as "a developer sub-agent", "an Explore sub-agent", or "a sub-agent"
// while its type is not known.
function aSubAgent(type?: string): string {
	if (type === undefined) {
		return "a sub-agent";
	}
	const article = /^[aeiou]/i.test(type) ? "an" : "a";
	return `${article} ${type} sub-agent`;
}
