import { type Html, html } from "./html.ts";
import type { FindingAnswer, ReworkAnswer } from "./item-answer.ts";
import { lengthText } from "./length-text.ts";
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

// A work item's findings, oldest first, and under them its rework, at least.
export class FindingsSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(findings: readonly FindingAnswer[], rework: ReworkAnswer): Html {
		return html`<h2>Findings</h2>
${this.#findings(findings)}
<p>Rework, at least: ${reworkText(rework)}.</p>`;
	}

	#findings(findings: readonly FindingAnswer[]): Html {
		if (findings.length === 0) {
			return html`<p class="muted">No findings.</p>`;
		}
		return html`<table>
<thead><tr><th class="number">Number</th><th>When</th><th>Found by</th><th>Counts against</th><th>Text</th></tr></thead>
<tbody>${findings.map((finding) => this.#row(finding))}</tbody>
</table>`;
	}

	#row(finding: FindingAnswer): Html {
		return html`<tr><td class="number">${finding.number}</td><td class="time">${this.#times.clockTime(finding.at)}</td><td>${sideText(foundBySide(finding))}</td><td>${countsAgainstText(finding)}</td><td class="text">${finding.text}</td></tr>
`;
	}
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
function countsAgainstText(finding: FindingAnswer): string {
	if (finding.countsAgainst === undefined) {
		return "rejected";
	}
	return sideText({
		name: finding.countsAgainst,
		model: finding.countsAgainstModel,
		effort: finding.countsAgainstEffort,
		mixed: finding.countsAgainstMixed,
	});
}

// Such as "reviewer (claude-opus-5-5, medium)", "reviewer (claude-opus-5-5)"
// with no effort, or "main (claude-fable-5-2, high) mixed".
function sideText({ name, model, effort, mixed }: Side): string {
	if (model === undefined) {
		return name;
	}
	const mixedText = mixed === true ? " mixed" : "";
	return `${name} (${modelAndEffortText(model, effort)})${mixedText}`;
}

function reworkText({ usage, workingMs }: ReworkAnswer): Html | string {
	if (usage.length === 0 && workingMs === 0) {
		return "none recorded";
	}
	return html`${tokensFigure(usage)} tokens, ${moneyOf(usage)} (estimate), ${lengthText(workingMs)} of working time`;
}
