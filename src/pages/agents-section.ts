import { lengthText } from "../length-text.ts";
import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import { cell, modelAndEffortCell, numberCell } from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { wholePercentText } from "./quality-text.ts";
import { type SortValue, shareValue, wordValue } from "./sort-value.ts";
import { tokenCountOf } from "./token-count.ts";
import { countText } from "./tokens-figure.ts";
import type { AgentRowAnswer } from "./totals-answer.ts";

const PLAN: SectionPlan = {
	heading: "Agents",
	emptyLine: "No agent reported in this period.",
	columns: [
		{ name: "Agent" },
		{ name: "Model and effort" },
		{ name: "Runs", isNumber: true },
		{ name: "Tokens", isNumber: true },
		{ name: "Money (estimate)", isNumber: true },
		{ name: "Share of money", isNumber: true },
		{ name: "Working time", isNumber: true },
		{ name: "Share of working time", isNumber: true },
	],
};

const MAIN = "main";
const SUB_AGENT = "sub-agent";

// What each agent, model and effort spent, in the order of the answer.
export function agentsSection(agents: readonly AgentRowAnswer[]): Html {
	return tableSection(PLAN, agents.map(rowOf));
}

function rowOf(agent: AgentRowAnswer): Html {
	return row([
		cell(agentMark(agent), wordValue(agentName(agent))),
		modelAndEffortCell(agent),
		numberCell(countText(agent.runs), agent.runs),
		numberCell(countText(tokenCountOf(agent)), tokenCountOf(agent)),
		numberCell(moneyText(agent.costUsd), agent.costUsd),
		numberCell(shareText(agent.costShare), shareSort(agent.costShare)),
		numberCell(lengthText(agent.workingMs), agent.workingMs),
		numberCell(shareText(agent.workingShare), shareSort(agent.workingShare)),
	]);
}

function agentName({ main, subAgentType }: AgentRowAnswer): string {
	if (main === true) {
		return MAIN;
	}
	return subAgentType ?? SUB_AGENT;
}

// A type of sub-agent that is called "main" or "sub-agent" says it is one, so
// that its row is not taken for another's.
function agentMark(agent: AgentRowAnswer): Html {
	return html`${whoMark(agentName(agent))}${confusionNote(agent)}`;
}

function confusionNote({ main, subAgentType }: AgentRowAnswer): Html {
	const isConfusing =
		main !== true && (subAgentType === MAIN || subAgentType === SUB_AGENT);
	return isConfusing
		? html` <span class="muted">a sub-agent's type</span>`
		: html``;
}

function shareText(share?: number): string {
	return share === undefined ? "" : wholePercentText(share, 1);
}

function shareSort(share?: number): SortValue {
	return share === undefined ? undefined : shareValue(share, 1);
}
