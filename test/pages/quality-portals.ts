import assert from "node:assert/strict";
import { PERIODS } from "../../src/pages/quality-period.ts";
import { QualityView } from "../../src/pages/quality-view.ts";
import type { RetrospectivePeriodAnswer } from "../../src/pages/retrospective-periods-answer.ts";
import type { RetrospectivesAnswer } from "../../src/pages/retrospectives-answer.ts";
import type { TotalsAnswer } from "../../src/pages/totals-answer.ts";
import { noon, Portal, task } from "../api/portal.ts";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	subAgentRequest,
} from "../telemetry/batches.ts";

const MINUTE = 60_000;

export async function qualityPage(portal: Portal, query = ""): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP/totals${query}`);
	return text;
}

// The part of the page from one heading to the next heading of its level.
export function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}</h2>`);
	assert.notEqual(start, -1, `The page has no section ${heading}.`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

export function textOf(markup: string): string {
	return markup
		.replace(/<[^>]*>/g, "")
		.replace(/&#39;/g, "'")
		.trim();
}

// The rows of the table of a section, each as the text of its cells, with a
// cell's lines joined by " | ".
export function rowsOf(section: string): string[][] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(section)?.[1];
	assert.notEqual(body, undefined, "The section has no table.");
	return (body ?? "")
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			row
				.split(/<\/td>/)
				.filter((cell) => cell.includes("<td"))
				.map((cell) => linesOfCell(cell).join(" | ")),
		);
}

// A head of a table: its text, the colour of its mark when it is one, and
// whether it stands right.
export type Head = {
	readonly text: string;
	readonly markColour?: string;
	readonly standsRight: boolean;
};

// The heads of the table of a section.
export function headsOf(section: string): Head[] {
	const head = captured(/<thead>([\s\S]*?)<\/thead>/, section);
	return [...head.matchAll(/<th([^>]*)>([\s\S]*?)<\/th>/g)].map(
		([, attributes, content]) => {
			const markColour = /<span class="mark (\w+)"/.exec(content ?? "")?.[1];
			return {
				text: textOf(content ?? ""),
				standsRight: /class="number"/.test(attributes ?? ""),
				...(markColour === undefined ? {} : { markColour }),
			};
		},
	);
}

function linesOfCell(cell: string): string[] {
	return cell
		.replace(/^[\s\S]*?<td[^>]*>/, "")
		.replace(/<div[^>]*>/g, "\n")
		.split("\n")
		.map(textOf)
		.filter((line) => line !== "");
}

// The label of a part of a section.
export function subHeadOf(label: string): string {
	return `<div class="sub-head">${label}</div>`;
}

// A section split at a heading of the level below: the part before it, and
// the part from it to the section's end. Each part has one table at most,
// which rowsOf reads.
export function partsOf(
	section: string,
	heading: string,
): { readonly before: string; readonly from: string } {
	const start = section.indexOf(subHeadOf(heading));
	assert.notEqual(start, -1, `The section has no part ${heading}.`);
	return { before: section.slice(0, start), from: section.slice(start) };
}

// The figures under the head, each as its number and its words.
export function figuresOf(page: string): string[][] {
	const row =
		/<div class="tiles">([\s\S]*?)<\/div>\n<div class="summary">/.exec(page);
	assert.notEqual(row, null, "The page has no row of figures.");
	return [
		...(row?.[1] ?? "").matchAll(/<div class="tile">([\s\S]*?)<\/div>/g),
	].map(([, figure]) => [
		textOf(
			captured(/<span class="figure-number">([\s\S]*?)<\/span> <span/, figure),
		),
		textOf(captured(/<span class="muted">([\s\S]*?)<\/span>/, figure)),
	]);
}

// The five lines under the figures, as text.
export function linesOf(page: string): string[] {
	const list = captured(/<ul class="lines">([\s\S]*?)<\/ul>/, page);
	return [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, line]) =>
		textOf(line ?? ""),
	);
}

// What the first group of the pattern holds in the text. A test fails when
// the text has none, so that nothing passes because a thing was not found.
export function captured(pattern: RegExp, text = ""): string {
	const found = pattern.exec(text)?.[1];
	assert.notEqual(found, undefined, `${pattern} found nothing.`);
	return found ?? "";
}

// What follows a marker on the page, such as a heading.
export function afterMarker(page: string, marker: string): string {
	const start = page.indexOf(marker);
	assert.notEqual(start, -1, `The page has no ${marker}.`);
	return page.slice(start + marker.length);
}

// A request of the main agent that ends so many minutes after noon and took
// so many.
export function mainRequest(endsAt: number, took = 1) {
	return {
		...apiRequest(noon.add({ minutes: endsAt })),
		duration_ms: { intValue: took * MINUTE },
	};
}

// The project AP with its tasks AP-1 and AP-2 and its defect AP-3, and its
// session 1, opened at noon by the Claude Code session of the fixtures, that
// holds AP-1 from minute 1.
export async function portalWithSessionHoldingAP1(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/items", task("The second task"));
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "The first defect",
		description: "",
	});
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

// What the session 1 did by minute 20: the main agent worked from minute 2 to
// 4, a developer sub-agent and a sub-agent with no type worked, a reviewer
// found a fault in the developer's work and the tester's finding was
// rejected, AP-1 was done at minute 10, and the defect AP-3 was found, worked
// on, and done as caused by AP-1.
export async function portalWithWork(): Promise<Portal> {
	const portal = await portalWithSessionHoldingAP1();
	portal.atMinute(10);
	await portal.postLogs(
		batchOf(
			mainRequest(4, 2),
			{
				...subAgentRequest(noon.add({ minutes: 6 }), "dev-1", "developer"),
				duration_ms: { intValue: MINUTE },
			},
			{
				...subAgentRequest(noon.add({ minutes: 7 }), "other-1"),
				duration_ms: { intValue: MINUTE },
			},
		),
	);
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	portal.atMinute(12);
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	portal.atMinute(14);
	await portal.postLogs(batchOf(mainRequest(14, 2)));
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});
	await portal.measureToolCall(1, 100, 400);
	return portal;
}

// The addresses of the retrospectives, as AP-123 and AP-125 have them.

const RETROSPECTIVES = "/projects/AP/retrospectives";

// The session starts a retrospective, or takes it over.
export async function startRetrospective(
	portal: Portal,
	session = 1,
): Promise<void> {
	await portal.post(RETROSPECTIVES, { session });
}

export async function makeKind(
	portal: Portal,
	name: string,
	session = 1,
): Promise<void> {
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session,
		name,
		belongs: `What belongs under ${name}`,
	});
}

// A finding to sort, by its work item and its number, and the kind it goes
// under.
export type Sorting = {
	readonly item: string;
	readonly number: number;
	readonly kind: number;
};

export async function sortFindings(
	portal: Portal,
	findings: readonly Sorting[],
	session = 1,
): Promise<void> {
	await portal.post(`${RETROSPECTIVES}/sort`, { session, findings });
}

// The session that holds the retrospective, 1 unless named, makes a
// suggestion about the kind, 1 unless named.
export async function suggest(
	portal: Portal,
	text: string,
	{ kind = 1, session = 1 }: { kind?: number; session?: number } = {},
): Promise<void> {
	await postAnswered(portal, `${RETROSPECTIVES}/suggestions`, {
		session,
		text,
		kind,
	});
}

// A state to set a suggestion to: in effect with its commit, or helped or
// withdrawn with why, by the session, 1 unless named.
export type SuggestionStateCall = { readonly session?: number } & (
	| { readonly state: "in-effect"; readonly commit: string }
	| { readonly state: "helped" | "withdrawn"; readonly why: string }
);

export async function setSuggestionState(
	portal: Portal,
	suggestion: number,
	{ session = 1, ...state }: SuggestionStateCall,
): Promise<void> {
	await postAnswered(
		portal,
		`${RETROSPECTIVES}/suggestions/${suggestion}/state`,
		{ session, ...state },
	);
}

// A post that must be answered with 200, so that no test passes on a write
// that was refused.
async function postAnswered(
	portal: Portal,
	path: string,
	body: object,
): Promise<void> {
	const { status, body: answer } = await portal.post(path, body);
	assert.equal(status, 200, JSON.stringify(answer));
}

// The rows of the table of suggestions alone, from the section Retrospectives.
export function suggestionRowsOf(section: string): string[][] {
	return rowsOf(suggestionsPartOf(section));
}

// The part of the section Retrospectives from the heading "Suggestions" to the
// heading "Kinds of fault".
export function suggestionsPartOf(section: string): string {
	const { from } = partsOf(section, "Suggestions");
	return partsOf(from, "Kinds of fault").before;
}

export async function recordFault(portal: Portal, item: string): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/finding`, {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
}

export async function recordRejectedFinding(
	portal: Portal,
	item: string,
): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/finding`, {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});
}

// An answer with nothing in it, in the form of the real address, for a test
// to change by hand where the portal cannot make the case.
export function emptyAnswer(
	overrides: Partial<TotalsAnswer> = {},
): TotalsAnswer {
	return {
		to: "2026-12-04T12:00:00Z",
		usage: [],
		unassigned: [],
		time: {
			workingMs: 0,
			waitingMs: 0,
			unassignedWorkingMs: 0,
			defectWorkingMs: 0,
		},
		itemsDone: 0,
		defectsFound: 0,
		defectsWorkedOn: 0,
		overhead: { calls: 0 },
		faultsCaught: 0,
		rework: { usage: [], workingMs: 0 },
		rows: [],
		agents: [],
		defects: [],
		faultsBy: [],
		finders: [],
		faultsByItem: [],
		weeks: [WEEK_OF_NOTHING],
		...overrides,
	};
}

export const WEEK_OF_NOTHING = {
	startsAt: "2026-11-30T00:00:00Z",
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 0,
	workingMs: 0,
	waitingMs: 0,
	defectsFound: 0,
	faultsCaught: 0,
};

// The reading of a project with nothing: no retrospective, no kind, no
// suggestion, no finding under no kind and none due.
export const NO_RETROSPECTIVES: RetrospectivesAnswer = {
	retrospectives: [],
	kinds: [],
	suggestions: [],
	unsorted: { findings: [], rest: 0 },
};

// The page made by hand from an answer, for everything, with the reading of
// a project with nothing and no period.
export function pageOf(answer: TotalsAnswer, timeZone = "UTC"): string {
	return renderedPage({ answer, retrospectives: NO_RETROSPECTIVES, timeZone });
}

// The page made by hand from a reading of the retrospectives, with a totals
// answer with nothing in it and no period.
export function pageOfReading(retrospectives: RetrospectivesAnswer): string {
	return renderedPage({ answer: emptyAnswer(), retrospectives });
}

// The page made by hand from the periods of the work after each
// retrospective, with a totals answer and a reading with nothing in them.
export function pageOfPeriods(
	periods: readonly RetrospectivePeriodAnswer[],
): string {
	return renderedPage({
		answer: emptyAnswer(),
		retrospectives: NO_RETROSPECTIVES,
		periods,
	});
}

type HandMadePage = {
	readonly answer: TotalsAnswer;
	readonly retrospectives: RetrospectivesAnswer;
	readonly periods?: readonly RetrospectivePeriodAnswer[];
	readonly timeZone?: string;
};

function renderedPage({
	answer,
	retrospectives,
	periods = [],
	timeZone = "UTC",
}: HandMadePage): string {
	const everything = PERIODS[2];
	if (everything === undefined) {
		throw new Error("The periods lost everything.");
	}
	return new QualityView(
		{
			project: { key: "AP", name: "Agents Portal" },
			period: everything,
			answer,
			retrospectives,
			periods,
		},
		timeZone,
	)
		.render()
		.toString();
}
