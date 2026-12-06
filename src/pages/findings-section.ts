import { countedHeading } from "./counted-heading.ts";
import { type Html, html } from "./html.ts";
import type { FindingAnswer, ReworkAnswer } from "./item-answer.ts";
import { joinedHtml } from "./joined-html.ts";
import { lengthText } from "./length-text.ts";
import { whoMark } from "./marks.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { moneyOf } from "./money-text.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

// One side of a finding: who, and the model and effort of their work when it
// is known.
type Side = {
	readonly name: string;
	readonly model?: string;
	readonly effort?: string;
	readonly mixed?: true;
};

const REJECTED = html`<span class="muted">rejected</span>`;

// A work item's findings, oldest first: a tally, its rework, at least, and the
// table.
export class FindingsSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(findings: readonly FindingAnswer[], rework: ReworkAnswer): Html {
		const reworkLine = html`<p>Rework, at least: ${reworkText(rework)}.</p>`;
		if (findings.length === 0) {
			return html`<h2>Findings</h2>
<p class="muted">No findings.</p>
${reworkLine}`;
		}
		return html`${countedHeading("Findings", findings.length)}
${tallyLine(findings)}
${reworkLine}
<table>
<thead><tr><th class="number">#</th><th>What was wrong</th><th>Counts against</th><th>Found by</th><th>When</th></tr></thead>
<tbody>${findings.map((finding) => this.#row(finding))}</tbody>
</table>`;
	}

	#row(finding: FindingAnswer): Html {
		return html`<tr><td class="number">${finding.number}</td><td class="text">${finding.text}</td><td>${countsAgainstCell(finding)}</td><td>${sideMark(foundBySide(finding))}</td><td class="time">${this.#times.clockTime(finding.at)}</td></tr>
`;
	}
}

// Such as "Counts against: main 12, developer 4, rejected 1. Found by:
// reviewer 16, human 1."
function tallyLine(findings: readonly FindingAnswer[]): Html {
	const against = findings.flatMap(({ countsAgainst }) =>
		countsAgainst === undefined ? [] : [countsAgainst],
	);
	const rejectedCount = findings.length - against.length;
	const rejected =
		rejectedCount === 0 ? [] : [html`${REJECTED} ${rejectedCount}`];
	const foundBy = findings.map((finding) => finding.foundBy);
	return html`<p class="tally">Counts against: ${joinedHtml([...tallyOf(against), ...rejected], ", ")}. Found by: ${joinedHtml(tallyOf(foundBy), ", ")}.</p>`;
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

function foundBySide(finding: FindingAnswer): Side {
	return {
		name: finding.foundBy,
		model: finding.foundByModel,
		effort: finding.foundByEffort,
		mixed: finding.foundByMixed,
	};
}

// A finding counts against someone, or is rejected.
function countsAgainstCell(finding: FindingAnswer): Html {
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

// The model and effort are under the pointer: such as "claude-opus-5-5,
// medium", "claude-opus-5-5" with no effort, or "claude-fable-5-2, high,
// mixed". A side with no model has nothing there.
function sideMark({ name, model, effort, mixed }: Side): Html {
	if (model === undefined) {
		return whoMark(name);
	}
	const mixedText = mixed === true ? ", mixed" : "";
	return whoMark(name, `${modelAndEffortText(model, effort)}${mixedText}`);
}

function reworkText({ usage, workingMs }: ReworkAnswer): Html | string {
	if (usage.length === 0 && workingMs === 0) {
		return "none recorded";
	}
	return html`${tokensFigure(usage)} tokens, ${moneyOf(usage)} (estimate), ${lengthText(workingMs)} of working time`;
}
