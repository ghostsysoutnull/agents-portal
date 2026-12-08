import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import type { FindingAnswer, ReworkAnswer } from "./item-answer.ts";
import { joinedHtml } from "./joined-html.ts";
import { whoMark } from "./marks.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { panel } from "./panel.ts";
import type { PathLinks } from "./path-links.ts";
import { spentText } from "./spent-text.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";
import { workItemLink } from "./work-item-link.ts";

// One side of a finding: who, and the model and effort of their work when it
// is known.
type Side = {
	readonly name: string;
	readonly model?: string;
	readonly effort?: string;
	readonly mixed?: true;
};

const REJECTED = html`<span class="muted">rejected</span>`;

const FOR_LATER = html`<span class="muted">for later</span>`;

// A work item's findings, oldest first: a tally, its rework, at least, and the
// table.
export class FindingsSection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #links: PathLinks;

	constructor(times: TimeText, project: string, links: PathLinks) {
		this.#times = times;
		this.#project = project;
		this.#links = links;
	}

	render(findings: readonly FindingAnswer[], rework: ReworkAnswer): Html {
		const reworkLine = html`<p>Rework, at least: ${spentText(rework, tokensFigure)}.</p>`;
		const heading = countedHeading("Findings", findings.length);
		if (findings.length === 0) {
			return panel(
				heading,
				html`<p class="muted">No findings.</p>
${reworkLine}`,
			);
		}
		return panel(
			heading,
			html`${tallyLine(findings)}
${reworkLine}
<table>
<thead><tr><th class="number">#</th><th>What was wrong</th><th>Counts against</th><th>Found by</th><th>When</th></tr></thead>
<tbody>${findings.map((finding) => this.#row(finding))}</tbody>
</table>`,
		);
	}

	#row(finding: FindingAnswer): Html {
		return html`<tr><td class="number">${finding.number}</td><td class="text">${this.#links.render(finding.text)}</td><td>${countsAgainstCell(this.#project, finding)}</td><td>${sideMark(foundBySide(finding))}</td><td class="time">${this.#times.clockTime(finding.at)}</td></tr>
`;
	}
}

// A finding counts against someone, is rejected, or is for later and names the
// work item it concerns.
export function countsAgainstCell(
	project: string,
	finding: FindingAnswer,
): Html {
	if (finding.forLater !== undefined) {
		return html`<span class="muted">for later:</span> ${workItemLink(project, finding.forLater)}`;
	}
	if (finding.countsAgainst === undefined) {
		return REJECTED;
	}
	return sideMark({
		name: finding.countsAgainst,
		model: finding.countsAgainstModel,
		effort: finding.countsAgainstEffort,
		mixed: finding.countsAgainstMixed,
	});
}

// Such as "Counts against: main 12, developer 4, rejected 1, for later 2.
// Found by: reviewer 16, human 1."
function tallyLine(findings: readonly FindingAnswer[]): Html {
	const against = findings.flatMap(({ countsAgainst }) =>
		countsAgainst === undefined ? [] : [countsAgainst],
	);
	const outcomes = [
		...tallyOf(against),
		...countedWords(REJECTED, findings.filter(isRejected).length),
		...countedWords(FOR_LATER, findings.filter(isForLater).length),
	];
	const foundBy = findings.map((finding) => finding.foundBy);
	return html`<p class="tally">Counts against: ${joinedHtml(outcomes, ", ")}. Found by: ${joinedHtml(tallyOf(foundBy), ", ")}.</p>`;
}

function isRejected({ rejected }: FindingAnswer): boolean {
	return rejected === true;
}

function isForLater({ forLater }: FindingAnswer): boolean {
	return forLater !== undefined;
}

// Nothing for none.
function countedWords(words: Html, count: number): Html[] {
	return count === 0 ? [] : [html`${words} ${count}`];
}

// Each name as a mark and its count, the largest count first, and names of
// the same count in the order of the alphabet.
function tallyOf(names: readonly string[]): Html[] {
	const counts = new Map<string, number>();
	for (const name of names) {
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return [...counts]
		.sort(
			([name, count], [otherName, otherCount]) =>
				otherCount - count || name.localeCompare(otherName),
		)
		.map(([name, count]) => html`${whoMark(name)} ${count}`);
}

export function foundBySide(finding: FindingAnswer): Side {
	return {
		name: finding.foundBy,
		model: finding.foundByModel,
		effort: finding.foundByEffort,
		mixed: finding.foundByMixed,
	};
}

// The model and effort are under the pointer: such as "claude-opus-5-5,
// medium", "claude-opus-5-5" with no effort, or "claude-fable-5-2, high,
// mixed". A side with no model has nothing there.
export function sideMark({ name, model, effort, mixed }: Side): Html {
	if (model === undefined) {
		return whoMark(name);
	}
	const mixedText = mixed === true ? ", mixed" : "";
	return whoMark(name, `${modelAndEffortText(model, effort)}${mixedText}`);
}
