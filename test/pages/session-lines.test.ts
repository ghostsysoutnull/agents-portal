import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	LiveSession,
	PricedUsageTotal,
	RunAnswer,
} from "../../src/pages/activity-answer.ts";
import { SessionsSection } from "../../src/pages/sessions-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

// The line of a live session: the work item it holds and where that work
// item is, then its tokens and its money.

const asOf = "2026-12-04T12:05:00Z";
const noon = "2026-12-04T12:00:00Z";

const SLICE = { number: 10, title: "The figures of quality" };
const EPIC = { number: 3, title: "What the portal measures" };

const SLICE_PART =
	'<span class="muted">·</span> <a href="/projects/AP/slices/10" title="The figures of quality">slice 10</a>';
const EPIC_PART =
	'<span class="muted">·</span> <a href="/projects/AP/epics/3" title="What the portal measures">epic 3</a>';

const HELD =
	'Holds <strong><a href="/projects/AP/items/AP-38">AP-38</a></strong> <span class="muted">feature</span> The Quality page';

function usage(costUsd: number, model = "claude-opus-5-5"): PricedUsageTotal {
	return {
		model,
		inputTokens: 1,
		outputTokens: 1,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd,
	};
}

function reported(totals: readonly PricedUsageTotal[]): RunAnswer {
	return { startedAt: noon, lastReportAt: noon, usage: totals };
}

const NOT_REPORTED: RunAnswer = { startedAt: noon, usage: [] };

function liveSession(fields: Partial<LiveSession>): LiveSession {
	return {
		session: { number: 1, agent: "Claude Code", lastSignOfLife: noon },
		runs: [NOT_REPORTED],
		...fields,
	};
}

function holding(fields: Partial<LiveSession> = {}): LiveSession {
	return liveSession({
		item: { id: "AP-38", kind: "feature", title: "The Quality page" },
		heldSince: noon,
		...fields,
	});
}

// The paragraph of the one session's line, without its tags.
function lineOf(session: LiveSession): string {
	const section = new SessionsSection(new TimeText("UTC", asOf), "AP");
	const line = /<p>(.*)<\/p>/.exec(section.renderLive([session]).toString());
	return line?.[1] ?? "";
}

test("a session's line has the place of its work item after its title, before the comma", () => {
	const line = lineOf(holding({ slice: SLICE, epic: EPIC }));

	assert.ok(line.startsWith(`${HELD} ${SLICE_PART} ${EPIC_PART}, for 5 min.`));
});

test("a session whose work item is in a slice alone has the slice", () => {
	const line = lineOf(holding({ slice: SLICE }));

	assert.ok(line.startsWith(`${HELD} ${SLICE_PART}, for 5 min.`));
});

test("a session whose work item is in an epic alone has the epic", () => {
	const line = lineOf(holding({ epic: EPIC }));

	assert.ok(line.startsWith(`${HELD} ${EPIC_PART}, for 5 min.`));
});

test("a session whose work item is in neither reads as before", () => {
	const line = lineOf(holding());

	assert.ok(line.startsWith(`${HELD}, for 5 min.`));
});

test("a session that holds no work item reads as before", () => {
	const line = lineOf(liveSession({}));

	assert.ok(line.startsWith("Holds no work item. Last sign of life"));
});

test("a session with a slice and an epic and no work item, which the answer cannot give, holds no work item and has no place", () => {
	const line = lineOf(liveSession({ slice: SLICE, epic: EPIC }));

	assert.ok(line.startsWith("Holds no work item. Last sign of life"));
	assert.doesNotMatch(line, /slice|epic/);
});

// What the line says after its tokens.
function moneyOf(runs: readonly RunAnswer[]): string {
	const after =
		/Tokens so far: (?:no data|<span[^>]*>[^<]*<\/span>)\.(.*)$/.exec(
			lineOf(liveSession({ runs })),
		);
	return after?.[1] ?? "no tokens";
}

test("a session's money is the sum over its runs and the models of each", () => {
	const runs = [
		reported([usage(3.5), usage(1.25, "claude-haiku-5-5")]),
		reported([usage(16.65)]),
	];

	assert.equal(moneyOf(runs), " Money so far (estimate): $21.40.");
});

test("a session's money under a cent reads under $0.01", () => {
	const runs = [reported([usage(0.002)]), reported([usage(0.003)])];

	assert.equal(moneyOf(runs), " Money so far (estimate): under $0.01.");
});

test("a session whose runs reported and used nothing reads $0.00", () => {
	assert.equal(moneyOf([reported([])]), " Money so far (estimate): $0.00.");
});

test("a session none of whose runs reported has no sentence of money", () => {
	assert.equal(moneyOf([NOT_REPORTED]), "");
});
