import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	LiveSession,
	PricedUsageTotal,
	RunAnswer,
} from "../../src/pages/activity-answer.ts";
import { SessionsSection } from "../../src/pages/sessions-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

// The card of a live session: the work item it holds and where that work item
// is, then its last sign of life, its tokens and its money.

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
const FOR_5_MIN = '<span class="muted">for 5 min</span>';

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

function cardOf(session: LiveSession): string {
	const section = new SessionsSection(new TimeText("UTC", asOf), "AP");
	return section.render([session], []).toString();
}

// What the card says of what the session holds.
function holdsOf(session: LiveSession): string {
	const holds = /<div class="session-holds">(.*)<\/div>/.exec(cardOf(session));
	return holds?.[1] ?? "";
}

test("a session's card has the place of its work item after its title, before how long", () => {
	const holds = holdsOf(holding({ slice: SLICE, epic: EPIC }));

	assert.equal(holds, `${HELD} ${SLICE_PART} ${EPIC_PART} ${FOR_5_MIN}`);
});

test("a session whose work item is in a slice alone has the slice", () => {
	const holds = holdsOf(holding({ slice: SLICE }));

	assert.equal(holds, `${HELD} ${SLICE_PART} ${FOR_5_MIN}`);
});

test("a session whose work item is in an epic alone has the epic", () => {
	const holds = holdsOf(holding({ epic: EPIC }));

	assert.equal(holds, `${HELD} ${EPIC_PART} ${FOR_5_MIN}`);
});

test("a session whose work item is in neither has no place", () => {
	const holds = holdsOf(holding());

	assert.equal(holds, `${HELD} ${FOR_5_MIN}`);
});

test("a session that holds no work item says so", () => {
	const holds = holdsOf(liveSession({}));

	assert.equal(holds, '<span class="muted">Holds no work item</span>');
});

test("a session with a slice and an epic and no work item, which the answer cannot give, holds no work item and has no place", () => {
	const holds = holdsOf(liveSession({ slice: SLICE, epic: EPIC }));

	assert.equal(holds, '<span class="muted">Holds no work item</span>');
});

// What the card says of its money.
function moneyOf(runs: readonly RunAnswer[]): string {
	const money = /Money \(estimate\)<\/span> <b>(.*?)<\/b>/.exec(
		cardOf(liveSession({ runs })),
	);
	return money?.[1] ?? "no money";
}

test("a session's money is the sum over its runs and the models of each", () => {
	const runs = [
		reported([usage(3.5), usage(1.25, "claude-haiku-5-5")]),
		reported([usage(16.65)]),
	];

	assert.equal(moneyOf(runs), "$21.40");
});

test("a session's money under a cent reads under $0.01", () => {
	const runs = [reported([usage(0.002)]), reported([usage(0.003)])];

	assert.equal(moneyOf(runs), "under $0.01");
});

test("a session whose runs reported and used nothing reads $0.00", () => {
	assert.equal(moneyOf([reported([])]), "$0.00");
});

test("a session none of whose runs reported has no data for its money", () => {
	assert.equal(moneyOf([NOT_REPORTED]), "no data");
});

test("a session's card has the figures last sign of life, tokens and money, in that order", () => {
	const figures = /<div class="session-figures">(.*)<\/div>/.exec(
		cardOf(liveSession({})),
	);

	assert.deepEqual(
		(figures?.[1] ?? "").match(/<span class="muted">([^<]*)<\/span>/g),
		[
			'<span class="muted">Last sign of life</span>',
			'<span class="muted">You last spoke</span>',
			'<span class="muted">Context</span>',
			'<span class="muted">Tokens</span>',
			'<span class="muted">Money (estimate)</span>',
		],
	);
});
