import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import type {
	TimelineRunAnswer,
	TimelineStepAnswer,
} from "../../src/pages/timeline-answer.ts";
import {
	AS_OF,
	DEFAULT_CHOICE,
	elementsOf,
	firstElementOf,
	laneOf,
	renderedTimeline,
	runOf,
	shareOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The panel of one session with the runs given, in a window of 2 minutes that
// ends at AS_OF, from 11:58:00.
function panelWith(...runs: TimelineRunAnswer[]): string {
	return renderedTimeline(timelineOf([laneOf({ runs })]));
}

function stepOf(
	at: string,
	changes: Partial<TimelineStepAnswer> = {},
): TimelineStepAnswer {
	return {
		at,
		requests: 1,
		outputTokens: 20,
		tools: [],
		recordedAt: "2026-12-04T11:59:10Z",
		...changes,
	};
}

function lastOf(markup: string): string {
	return plainTextOf(
		new Html(
			/<div class="tl-last">([\s\S]*?)<\/div>/g.exec(
				markup.split("tl-run")[1] ?? "",
			)?.[0] ?? "",
		),
	).trim();
}

test("a run's mark is its name in the colour of the section Work", () => {
	const markup = panelWith(
		runOf(),
		runOf({ subAgentId: "a", subAgentType: "developer" }),
		runOf({ subAgentId: "b", subAgentType: "reviewer" }),
		runOf({ subAgentId: "c" }),
	);

	assert.deepEqual(
		[
			...markup.matchAll(
				/<div class="tl-label"><span class="mark (\w+)">([^<]*)</g,
			),
		].map(([, colour, name]) => `${name} ${colour}`),
		["main violet", "developer blue", "reviewer amber", "sub-agent grey"],
	);
});

test("a running run's bar goes from its start to 20 seconds past the right edge", () => {
	const bar = firstElementOf(panelWith(runOf()), "tl-bar");

	assert.equal(shareOf(bar, "left"), 50);
	assert.equal(
		(shareOf(bar, "left") + shareOf(bar, "width")).toFixed(2),
		(100 + (20 / 120) * 100).toFixed(2),
	);
});

test("a run that began before the window has its bar from the left edge", () => {
	const markup = panelWith(runOf({ startedAt: "2026-12-04T11:00:00Z" }));

	const bar = firstElementOf(markup, "tl-bar");

	assert.equal(shareOf(bar, "left"), 0);
});

test("a finished run's bar ends at its end, and it has no dot", () => {
	const markup = panelWith(
		runOf({
			startedAt: "2026-12-04T11:58:30Z",
			finishedAt: "2026-12-04T11:59:30Z",
		}),
	);

	const bar = firstElementOf(markup, "tl-bar");

	assert.deepEqual([shareOf(bar, "left"), shareOf(bar, "width")], [25, 50]);
	assert.doesNotMatch(markup, /<i class="tl-head[^"]*" title/);
});

test("a cell stands at its step, as wide as 5 seconds, and its first step may begin left of the edge", () => {
	const markup = panelWith(
		runOf({
			steps: [stepOf("2026-12-04T11:57:55Z"), stepOf("2026-12-04T11:59:00Z")],
		}),
	);

	const cells = elementsOf(markup, "tl-cell").filter(
		(cell) => cell.title !== "",
	);

	assert.deepEqual(
		cells.map((cell) => [shareOf(cell, "left"), shareOf(cell, "width")]),
		[
			[-4.167, 4.167],
			[50, 4.167],
		],
	);
});

test("a cell is brighter with more output, in four levels", () => {
	const markup = panelWith(
		runOf({
			steps: [0, 20, 499, 500, 1999, 2000].map((outputTokens, index) =>
				stepOf(`2026-12-04T11:59:${String(index * 5).padStart(2, "0")}Z`, {
					outputTokens,
				}),
			),
		}),
	);

	const opacities = elementsOf(markup, "tl-cell")
		.filter((cell) => cell.title !== "")
		.map((cell) => Number(/opacity:([\d.]+)/.exec(cell.style)?.[1]));

	assert.equal(new Set(opacities).size, 4);
	assert.deepEqual(
		opacities,
		[...opacities].sort((one, other) => one - other),
	);
});

test("under the pointer a cell says its time, its model requests and its tools", () => {
	const markup = panelWith(
		runOf({
			steps: [
				stepOf("2026-12-04T11:59:00Z"),
				stepOf("2026-12-04T11:59:05Z", {
					requests: 2,
					outputTokens: 1500,
					tools: ["Bash", "Edit"],
				}),
				stepOf("2026-12-04T11:59:10Z", {
					requests: 0,
					outputTokens: 0,
					tools: ["Read"],
				}),
				stepOf("2026-12-04T11:59:15Z", {
					requests: 1000,
					outputTokens: 1_234_567,
				}),
			],
		}),
	);

	const titles = elementsOf(markup, "tl-cell")
		.filter((cell) => cell.title !== "")
		.map((cell) => cell.title);

	assert.deepEqual(titles, [
		"11:59:00 · 1 model request, 20 output tokens",
		"11:59:05 · 2 model requests, 1,500 output tokens · Bash, Edit",
		"11:59:10 · Read",
		"11:59:15 · 1,000 model requests, 1,234,567 output tokens",
	]);
});

test("a cell recorded 6 seconds before asOf is new, and one recorded 7 seconds before is not", () => {
	const markup = panelWith(
		runOf({
			steps: [
				stepOf("2026-12-04T11:59:40Z", { recordedAt: "2026-12-04T11:59:53Z" }),
				stepOf("2026-12-04T11:59:45Z", { recordedAt: "2026-12-04T11:59:54Z" }),
				stepOf("2026-12-04T11:59:50Z", { recordedAt: "2026-12-04T11:59:55Z" }),
			],
		}),
	);

	const flags = elementsOf(markup, "tl-cell")
		.filter((cell) => cell.title !== "")
		.map((cell) => cell.classes.includes("tl-new"));

	assert.deepEqual(flags, [false, true, true]);
});

test("a run with no report says no data, finished or not", () => {
	const running = panelWith(runOf());
	const finished = panelWith(runOf({ finishedAt: "2026-12-04T11:59:30Z" }));

	assert.deepEqual([lastOf(running), lastOf(finished)], ["no data", "no data"]);
});

test("a finished run says finished and its clock time, and a running one says how long ago it reported", () => {
	const finished = panelWith(
		runOf({
			lastReportAt: "2026-12-04T11:59:10Z",
			finishedAt: "2026-12-04T11:59:30Z",
		}),
	);
	const running = panelWith(runOf({ lastReportAt: "2026-12-04T11:59:24Z" }));

	assert.deepEqual(
		[lastOf(finished), lastOf(running)],
		["finished 11:59:30", "36 s ago"],
	);
});

test("a run reports while its last report is at most 15 seconds old, with dashes along its bar and a beating dot", () => {
	const markup = panelWith(runOf({ lastReportAt: "2026-12-04T11:59:45Z" }));

	assert.match(
		markup,
		/<i class="tl-head tl-reporting" title="It reported in the last 15 seconds\."><\/i>/,
	);
	assert.equal(elementsOf(markup, "tl-flow").length, 1);
	assert.match(
		markup,
		/class="tl-pulse tl-reporting" title="A run of it reported in the last 15 seconds\."/,
	);
});

test("a run whose last report is 16 seconds old does not report, and its dot is hollow", () => {
	const markup = panelWith(runOf({ lastReportAt: "2026-12-04T11:59:44Z" }));

	assert.match(
		markup,
		/<i class="tl-head" title="Running, with no report in the last 15 seconds\."><\/i>/,
	);
	assert.equal(elementsOf(markup, "tl-flow").length, 0);
	assert.match(
		markup,
		/class="tl-pulse" title="No run of it reported in the last 15 seconds\."/,
	);
});

test("a session's dot beats while any one of its runs reports", () => {
	const markup = panelWith(
		runOf({ lastReportAt: "2026-12-04T11:58:10Z" }),
		runOf({ subAgentId: "a", lastReportAt: "2026-12-04T11:59:50Z" }),
	);

	assert.match(markup, /class="tl-pulse tl-reporting"/);
});

test("the dashes flow along the last 40% of the window of a bar that began earlier", () => {
	const markup = panelWith(
		runOf({
			startedAt: "2026-12-04T11:58:10Z",
			lastReportAt: "2026-12-04T11:59:55Z",
		}),
	);

	const flow = firstElementOf(markup, "tl-flow");

	assert.equal(shareOf(flow, "left"), 60);
});

// The line of a run's models and efforts, as text.
function modelLineOf(markup: string): string {
	const found = /<span class="tl-model[\s\S]*?<\/span>(?=<\/div>)/.exec(markup);
	return plainTextOf(new Html(found?.[0] ?? "")).trim();
}

test("a run with one model has its name without claude- and its effort", () => {
	const markup = panelWith(
		runOf({
			models: [{ model: "claude-sonnet-5-5", effort: "medium", requests: 36 }],
		}),
	);

	assert.equal(modelLineOf(markup), "sonnet-5-5 · medium");
});

test("a run with two models has the second after a plus, dimmer", () => {
	const markup = panelWith(
		runOf({
			models: [
				{ model: "claude-sonnet-5-5", effort: "medium", requests: 36 },
				{ model: "claude-haiku-5-5", effort: "low", requests: 1 },
			],
		}),
	);

	assert.equal(modelLineOf(markup), "sonnet-5-5 · medium + haiku-5-5 · low");
	assert.match(markup, /<span class="tl-also"> \+ haiku-5-5 · low<\/span>/);
});

test("a model with no effort known is written with its name alone", () => {
	const markup = panelWith(
		runOf({ models: [{ model: "claude-haiku-5-5", requests: 2 }] }),
	);

	assert.equal(modelLineOf(markup), "haiku-5-5");
});

test("a run with no model has no text", () => {
	assert.doesNotMatch(panelWith(runOf()), /tl-model/);
});

test("with the models hidden no run has its text", () => {
	const answer = timelineOf([
		laneOf({
			runs: [runOf({ models: [{ model: "claude-haiku-5-5", requests: 2 }] })],
		}),
	]);

	const markup = renderedTimeline(answer, {
		...DEFAULT_CHOICE,
		modelsHidden: true,
	});

	assert.doesNotMatch(markup, /tl-model/);
});

test("under the pointer the text says each model's requests, in the singular for one", () => {
	const markup = panelWith(
		runOf({
			models: [
				{ model: "claude-sonnet-5-5", effort: "medium", requests: 36 },
				{ model: "claude-haiku-5-5", effort: "low", requests: 1 },
			],
		}),
	);

	assert.match(
		markup,
		/title="sonnet-5-5 · medium: 36 model requests, haiku-5-5 · low: 1 model request"/,
	);
});

test("a finished run's text stands still, at the left end", () => {
	const markup = panelWith(
		runOf({
			finishedAt: "2026-12-04T11:59:30Z",
			models: [{ model: "claude-haiku-5-5", requests: 2 }],
		}),
	);

	assert.match(
		markup,
		/<span class="tl-model tl-over" title="[^"]*">haiku-5-5<\/span>/,
	);
	assert.doesNotMatch(markup, /animation-delay/);
});

test("a running run's text starts as many seconds in as the seconds of asOf leave when divided by 28", () => {
	const runs = [
		runOf({ models: [{ model: "claude-haiku-5-5", requests: 2 }] }),
	];
	const secondsSince1970 =
		Temporal.Instant.from(AS_OF).epochMilliseconds / 1000;
	const expected = (secondsSince1970 % 28).toFixed(2);

	const here = panelWith(...runs);
	const later = renderedTimeline(
		timelineOf([laneOf({ runs })], { asOf: "2026-12-04T12:00:05.500Z" }),
	);

	assert.match(here, new RegExp(`animation-delay:-${expected}s`));
	assert.match(
		later,
		new RegExp(
			`animation-delay:-${((secondsSince1970 + 5.5) % 28).toFixed(2)}s`,
		),
	);
});

test("a tool's name and a model's name arrive escaped under the pointer", () => {
	const dirty = `<b>&"'`;
	const markup = panelWith(
		runOf({
			steps: [stepOf("2026-12-04T11:59:00Z", { tools: [dirty] })],
			models: [{ model: dirty, effort: dirty, requests: 2 }],
		}),
	);

	assert.doesNotMatch(markup, /<b>/);
	assert.deepEqual(
		elementsOf(markup, "tl-cell")
			.filter((cell) => cell.title !== "")
			.map((cell) => cell.title.split(" · ").pop()),
		[dirty],
	);
});

test("the pointer of the model text separates the thousands of requests", () => {
	const markup = panelWith(
		runOf({ models: [{ model: "claude-haiku-5-5", requests: 1234 }] }),
	);

	assert.match(markup, /title="haiku-5-5: 1,234 model requests"/);
});
