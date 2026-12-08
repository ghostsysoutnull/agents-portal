import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ItemPlacedDetails,
	ItemPlacedInEpicDetails,
	PricedUsageTotal,
} from "../../src/pages/activity-answer.ts";
import { costSection } from "../../src/pages/cost-section.ts";
import { FindingsSection } from "../../src/pages/findings-section.ts";
import { HistorySection } from "../../src/pages/history-section.ts";
import type {
	FindingAnswer,
	ReworkAnswer,
	RunOnWorkItem,
} from "../../src/pages/item-answer.ts";
import { ItemTimeSection } from "../../src/pages/item-time-section.ts";
import { NO_PATH_LINKS } from "../../src/pages/path-links.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { atMinute, created, itemAnswer } from "./item-answers.ts";

const at = "2026-12-04T12:00:00Z";
const noRework: ReworkAnswer = { usage: [], workingMs: 0 };

function usage(fields: Partial<PricedUsageTotal>): PricedUsageTotal {
	return {
		model: "claude-opus-5-5",
		effort: "medium",
		inputTokens: 1000,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd: 1.5,
		...fields,
	};
}

function run(fields: Partial<RunOnWorkItem>): RunOnWorkItem {
	return {
		session: 6,
		startedAt: at,
		usage: [usage({})],
		workingMs: 90_000,
		...fields,
	};
}

function findingsOf(findings: readonly FindingAnswer[], rework = noRework) {
	const section = new FindingsSection(
		new TimeText("UTC", at),
		"AP",
		NO_PATH_LINKS,
	);
	return section.render(findings, rework).toString();
}

function finding(fields: Partial<FindingAnswer>): FindingAnswer {
	return {
		number: 1,
		at,
		actor: { kind: "session", session: 6 },
		foundBy: "reviewer",
		text: "A fault.",
		countsAgainst: "main",
		...fields,
	};
}

test("a side of a finding with a model has its model and effort under the pointer", () => {
	const page = findingsOf([
		finding({ foundByModel: "claude-opus-5-5", foundByEffort: "medium" }),
	]);

	assert.match(
		page,
		/<td><span class="mark amber" title="claude-opus-5-5, medium">reviewer<\/span><\/td>/,
	);
});

test("a side of a finding with a model and no effort has its model under the pointer", () => {
	const page = findingsOf([finding({ foundByModel: "claude-opus-5-5" })]);

	assert.match(
		page,
		/<td><span class="mark amber" title="claude-opus-5-5">reviewer<\/span><\/td>/,
	);
});

test("a mixed side of a finding has mixed after its model under the pointer", () => {
	const page = findingsOf([
		finding({
			countsAgainstModel: "claude-fable-5-2",
			countsAgainstEffort: "high",
			countsAgainstMixed: true,
		}),
	]);

	assert.match(
		page,
		/<td><span class="mark violet" title="claude-fable-5-2, high, mixed">main<\/span><\/td>/,
	);
});

test("a side of a finding with no model has nothing under the pointer", () => {
	const page = findingsOf([finding({})]);

	assert.doesNotMatch(page, /title=/);
});

test("rework reads its tokens, money and working time", () => {
	const page = findingsOf([], {
		usage: [usage({ inputTokens: 984_000, costUsd: 0.4 })],
		workingMs: 64_657,
	});

	assert.match(
		page,
		/Rework, at least: <span title="[^"]*">984,000<\/span> tokens, \$0\.40 \(estimate\), 1 min of working time\./,
	);
});

test("a run of a work item has its name as a mark, its session, model and effort, tokens, money, share and working time", () => {
	const page = costSection("AP", { runs: [run({})], claims: [] }).toString();

	assert.match(
		page,
		/<tr><td><span class="mark violet">main<\/span><\/td><td><a href="\/projects\/AP\/sessions\/6">6<\/a><\/td><td><div>claude-opus-5-5, medium<\/div><\/td><td class="number"><div><span title="[^"]*">1,000<\/span><\/div><\/td><td class="number"><div>\$1\.50<\/div><\/td><td class="share">.*?100%<\/td><td class="number">1 min<\/td><\/tr>/,
	);
});

test("the columns of Cost are Run, Session, Model and effort, Tokens, Money, Share and Working time", () => {
	const page = costSection("AP", { runs: [run({})], claims: [] }).toString();

	assert.match(
		page,
		/<thead><tr><th>Run<\/th><th>Session<\/th><th>Model and effort<\/th><th class="number">Tokens<\/th><th class="number">Money \(estimate\)<\/th><th>Share<\/th><th class="number">Working time<\/th><\/tr><\/thead>/,
	);
});

test("a sub-agent's run is marked by its type, or sub-agent while it is not known", () => {
	const page = costSection("AP", {
		runs: [
			run({ subAgentId: "a1", subAgentType: "reviewer" }),
			run({ subAgentId: "a2" }),
		],
		claims: [],
	}).toString();

	assert.match(
		page,
		/<td><span class="mark amber">reviewer<\/span><\/td><td><a href="\/projects\/AP\/sessions\/6">6<\/a><\/td>[\s\S]*<td><span class="mark grey">sub-agent<\/span><\/td><td><a href="\/projects\/AP\/sessions\/6">6<\/a><\/td>/,
	);
});

test("a run that used several models has a line for each, with its own tokens and money", () => {
	const page = costSection("AP", {
		runs: [
			run({
				usage: [
					usage({}),
					usage({ model: "claude-haiku-5-5", effort: "low", costUsd: 0.0002 }),
				],
			}),
		],
		claims: [],
	}).toString();

	assert.match(
		page,
		/<div>claude-opus-5-5, medium<\/div><div>claude-haiku-5-5, low<\/div>[\s\S]*<div>\$1\.50<\/div><div>under \$0\.01<\/div>/,
	);
});

test("the last row of Cost is the total of tokens and money, without share and working time", () => {
	const page = costSection("AP", {
		runs: [run({}), run({ subAgentId: "a1" })],
		claims: [],
	}).toString();

	assert.match(
		page,
		/<tr><th colspan="3">Total<\/th><td class="number"><span title="[^"]*">2,000<\/span><\/td><td class="number">\$3\.00<\/td><td><\/td><td><\/td><\/tr>/,
	);
});

test("the money of Cost is headed as an estimate", () => {
	const page = costSection("AP", { runs: [run({})], claims: [] }).toString();

	assert.match(page, /<th class="number">Money \(estimate\)<\/th>/);
});

test("the time of a work item with runs is its working time, waiting and elapsed time, written as lengths", () => {
	const page = new ItemTimeSection(new TimeText("UTC", at), "AP")
		.render(
			itemAnswer({
				time: { workingMs: 821_288, waitingMs: 2_337, elapsedMs: 90_061_473 },
				claims: [{ session: 6, beganAt: at, endedAt: at }],
				runs: [run({})],
			}),
		)
		.toString();

	assert.match(
		page,
		/<p>Working time: 13 min\. Waiting: 2 s\. Elapsed: 1 d 1 h\.<\/p>/,
	);
});

test("the history names what an edit changed in the order title, description, kind, whatever order the event has", () => {
	const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

	const history = section.render([
		{
			at,
			actor: { kind: "api" },
			kind: "item-edited",
			details: { kind: "task", description: "", item: "AP-1", title: "New" },
		},
	]);

	assert.match(
		history.toString(),
		/changed the title, the description and the kind</,
	);
});

const PLACINGS_IN_HISTORY: ReadonlyArray<readonly [ItemPlacedDetails, string]> =
	[
		[{ item: "AP-1", slice: 3 }, "placed it in slice 3"],
		[{ item: "AP-1", slice: 3, from: 2 }, "moved it from slice 2 to slice 3"],
		[{ item: "AP-1", from: 2 }, "took it out of slice 2"],
	];

for (const [details, sentence] of PLACINGS_IN_HISTORY) {
	test(`the history of a work item names it "it" in a placing: "${sentence}"`, () => {
		const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

		const history = section.render([
			{ at, actor: { kind: "api" }, kind: "item-placed", details },
		]);

		const withoutLinks = history.toString().replace(/<\/?a[^>]*>/g, "");
		assert.match(withoutLinks, new RegExp(`<td>${sentence}</td>`));
	});
}

const PLACINGS_IN_EPICS_IN_HISTORY: ReadonlyArray<
	readonly [ItemPlacedInEpicDetails, string]
> = [
	[{ item: "AP-1", epic: 2 }, "placed it in epic 2"],
	[{ item: "AP-1", epic: 2, from: 1 }, "moved it from epic 1 to epic 2"],
	[{ item: "AP-1", from: 1 }, "took it out of epic 1"],
];

for (const [details, sentence] of PLACINGS_IN_EPICS_IN_HISTORY) {
	test(`the history of a work item names it "it" in a placing in an epic: "${sentence}"`, () => {
		const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

		const history = section.render([
			{ at, actor: { kind: "api" }, kind: "item-placed-in-epic", details },
		]);

		const withoutLinks = history.toString().replace(/<\/?a[^>]*>/g, "");
		assert.match(withoutLinks, new RegExp(`<td>${sentence}</td>`));
	});
}

test("the history of a work item links the epics of a placing, with no title under the pointer", () => {
	const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

	const history = section.render([
		{
			at,
			actor: { kind: "api" },
			kind: "item-placed-in-epic",
			details: { item: "AP-1", epic: 2, from: 1 },
		},
	]);

	assert.match(
		history.toString(),
		/<td>moved it from <a href="\/projects\/AP\/epics\/1">epic 1<\/a> to <a href="\/projects\/AP\/epics\/2">epic 2<\/a><\/td>/,
	);
});

test("the history of a work item links the slices of a placing", () => {
	const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

	const history = section.render([
		{
			at,
			actor: { kind: "api" },
			kind: "item-placed",
			details: { item: "AP-1", slice: 3, from: 2 },
		},
	]);

	assert.match(
		history.toString(),
		/<td>moved it from <a href="\/projects\/AP\/slices\/2">slice 2<\/a> to <a href="\/projects\/AP\/slices\/3">slice 3<\/a><\/td>/,
	);
});

test("the history of a work item has no mark for what happened and no heading of a group", () => {
	const section = new HistorySection(new TimeText("UTC", at), "AP", "AP-1");

	const history = section.render([
		{
			at,
			actor: { kind: "session", session: 1 },
			kind: "item-claimed",
			details: { item: "AP-1" },
		},
		{
			at,
			actor: { kind: "session", session: 1 },
			kind: "item-finished",
			details: { item: "AP-1" },
		},
	]);

	assert.deepEqual(
		[...history.toString().matchAll(/<td>([a-z ]+)<\/td><\/tr>/g)].map(
			([, sentence]) => sentence,
		),
		["claimed", "finished"],
	);
	assert.doesNotMatch(history.toString(), /class="mark/);
});

function timeSectionOf(
	answer: Parameters<ItemTimeSection["render"]>[0],
): string {
	return new ItemTimeSection(new TimeText("UTC", answer.asOf), "AP")
		.render(answer)
		.toString();
}

test("a work item never claimed reads Never claimed under Time, with no bar and no table", () => {
	const section = timeSectionOf(itemAnswer({}));

	assert.equal(
		section,
		'<section class="panel"><h2>Time</h2><div class="panel-body">\n<p class="muted">Never claimed.</p>\n</div></section>',
	);
});

test("under the line of Time come the bar, then the table of claims with no heading of its own", () => {
	const section = timeSectionOf(
		itemAnswer({
			asOf: atMinute(10),
			history: [created()],
			claims: [{ session: 10, beganAt: atMinute(5) }],
		}),
	);

	assert.match(
		section,
		/<\/p>\n<div class="timeline" aria-hidden="true">[\s\S]*<\/p>\n<table class="narrow">\n<thead><tr><th>Held by<\/th><th>From<\/th><th>To<\/th><th>For<\/th><\/tr><\/thead>/,
	);
	assert.doesNotMatch(section, /<h3>|Claims/);
});
