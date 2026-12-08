import {
	countsAgainstCell,
	foundBySide,
	sideMark,
} from "./findings-section.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import type { PathLinks } from "./path-links.ts";
import { countedText } from "./quality-text.ts";
import type {
	FindingUnderKindAnswer,
	KindOfRetrospectiveAnswer,
} from "./retrospective-detail-answer.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

const EMPTY_LINE = "It sorted no finding.";

// "Kinds of fault": each kind as a line that opens to the findings the
// retrospective sorted under it. A kind with no finding does not open.
export class RetrospectiveKindsSection {
	readonly #project: string;
	readonly #times: TimeText;
	readonly #links: PathLinks;

	constructor(project: string, times: TimeText, links: PathLinks) {
		this.#project = project;
		this.#times = times;
		this.#links = links;
	}

	render(kinds: readonly KindOfRetrospectiveAnswer[]): Html {
		const body =
			kinds.length === 0
				? html`<p class="muted">${EMPTY_LINE}</p>`
				: html`${kinds.map((kind) => this.#kind(kind))}`;
		return panel(html`Kinds of fault`, body);
	}

	#kind(kind: KindOfRetrospectiveAnswer): Html {
		const line = kindLine(kind);
		if (kind.findings.length === 0) {
			return html`<div class="kind-line">${line}</div>
`;
		}
		return html`<details><summary>${line}</summary>
<table>
<thead><tr><th>Work item</th><th class="number">#</th><th>When</th><th>Found by</th><th>What was wrong</th><th>Counts against</th></tr></thead>
<tbody>${kind.findings.map((finding) => this.#finding(finding))}</tbody>
</table></details>
`;
	}

	#finding(finding: FindingUnderKindAnswer): Html {
		return html`<tr><td>${workItemLink(this.#project, finding.item)}</td><td class="number">${finding.number}</td><td class="time">${this.#times.clockTime(finding.at)}</td><td>${sideMark(foundBySide(finding))}</td><td class="text">${this.#links.render(finding.text)}${this.#movedLine(finding)}</td><td>${countsAgainstCell(this.#project, finding)}</td></tr>
`;
	}

	#movedLine({ movedTo }: FindingUnderKindAnswer): Html {
		if (movedTo === undefined) {
			return html``;
		}
		return html`<div class="muted">Moved to ${movedTo.name} by retrospective ${retrospectiveLink(this.#project, movedTo.retrospective)}.</div>`;
	}
}

// Such as "Alpha: what belongs under it, 3 findings, made here".
function kindLine({
	name,
	belongs,
	findings,
	made,
}: KindOfRetrospectiveAnswer): Html {
	const count = countedText(findings.length, "finding", "findings");
	const madeHere = made === true ? ", made here" : "";
	return html`<strong>${name}</strong> <span class="muted">${belongs}</span> ${count}${madeHere}`;
}
