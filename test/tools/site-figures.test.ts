import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	type Answers,
	FIGURE_NAMES,
	type FigureName,
	type Figures,
	figuresOf,
	requireLiveSessions,
	type SessionsAnswer,
	type TotalsAnswer,
	writeFigures,
} from "../../tools/site-figures.ts";

const HOUR_MS = 3_600_000;
const DAY = "2026-12-08";

function totalsWith(changes: Partial<TotalsAnswer> = {}): TotalsAnswer {
	return {
		usage: [],
		itemsDone: 0,
		time: { workingMs: 0, defectWorkingMs: 0 },
		defects: [],
		faultsCaught: 0,
		rows: [],
		rework: { usage: [], workingMs: 0 },
		...changes,
	};
}

function sessionsIn(...states: string[]): SessionsAnswer {
	return { sessions: states.map((state) => ({ state })) };
}

function figuresWith(answers: Partial<Answers>): Figures {
	return figuresOf({
		totals: totalsWith(),
		sessions: sessionsIn(),
		day: DAY,
		...answers,
	});
}

function figuresOfTotals(changes: Partial<TotalsAnswer>): Figures {
	return figuresWith({ totals: totalsWith(changes) });
}

test("sessions counts every session the answer lists, whatever its state", () => {
	const figures = figuresWith({
		sessions: sessionsIn("ended", "live", "dead"),
	});

	assert.equal(figures.sessions, "3");
});

test("sessions with none listed is 0", () => {
	assert.equal(figuresWith({ sessions: sessionsIn() }).sessions, "0");
});

test("a count of a thousand or more has its thousands separated by a comma", () => {
	const figures = figuresOfTotals({ faultsCaught: 1235, itemsDone: 1000 });

	assert.equal(figures["faults-caught"], "1,235");
	assert.equal(figures["items-done"], "1,000");
});

test("items done is the answer's itemsDone", () => {
	assert.equal(figuresOfTotals({ itemsDone: 180 })["items-done"], "180");
});

test("faults caught is the answer's faultsCaught", () => {
	assert.equal(figuresOfTotals({ faultsCaught: 7 })["faults-caught"], "7");
});

test("spent is the sum of costUsd over usage, in whole dollars with thousands separated", () => {
	const figures = figuresOfTotals({
		usage: [{ costUsd: 1000.1 }, { costUsd: 152.2 }],
	});

	assert.equal(figures.spent, "$1,152");
});

test("spent with one entry of usage is its cost", () => {
	assert.equal(figuresOfTotals({ usage: [{ costUsd: 41.2 }] }).spent, "$41");
});

test("spent with no usage is $0", () => {
	assert.equal(figuresOfTotals({ usage: [] }).spent, "$0");
});

test("money rounds a half up", () => {
	assert.equal(figuresOfTotals({ usage: [{ costUsd: 0.5 }] }).spent, "$1");
	assert.equal(
		figuresOfTotals({ usage: [{ costUsd: 1152.5 }] }).spent,
		"$1,153",
	);
});

test("money below a half rounds down", () => {
	assert.equal(figuresOfTotals({ usage: [{ costUsd: 0.49 }] }).spent, "$0");
});

test("working time is time.workingMs in hours with one decimal", () => {
	const figures = figuresOfTotals({
		time: { workingMs: 164_455_649, defectWorkingMs: 0 },
	});

	assert.equal(figures["working-time"], "45.7 h");
});

test("a time of 0 is 0.0 h", () => {
	assert.equal(figuresOfTotals({})["working-time"], "0.0 h");
});

test("a time of a thousand hours or more has its thousands separated", () => {
	const figures = figuresOfTotals({
		time: { workingMs: 1234.5 * HOUR_MS, defectWorkingMs: 0 },
	});

	assert.equal(figures["working-time"], "1,234.5 h");
});

test("a time of a twentieth of an hour rounds up to 0.1 h", () => {
	const figures = figuresOfTotals({
		time: { workingMs: HOUR_MS / 20, defectWorkingMs: 0 },
	});

	assert.equal(figures["working-time"], "0.1 h");
});

test("defects is how many the answer lists", () => {
	const figures = figuresOfTotals({
		defects: [{ cause: "AP-4" }, {}, {}],
	});

	assert.equal(figures.defects, "3");
});

test("defects with a cause counts only the entries with the field cause", () => {
	const figures = figuresOfTotals({
		defects: [{ cause: "AP-4" }, {}, { cause: "AP-9" }],
	});

	assert.equal(figures["defects-with-cause"], "2");
});

test("defects with none listed are 0, and 0 with a cause", () => {
	const figures = figuresOfTotals({ defects: [] });

	assert.equal(figures.defects, "0");
	assert.equal(figures["defects-with-cause"], "0");
});

test("defect time is time.defectWorkingMs in hours", () => {
	const figures = figuresOfTotals({
		time: { workingMs: 0, defectWorkingMs: 12_790_679 },
	});

	assert.equal(figures["defect-time"], "3.6 h");
});

test("defect cost sums costUsd over the rows of the kind defect alone", () => {
	const figures = figuresOfTotals({
		rows: [
			{ kind: "feature", costUsd: 496.4 },
			{ kind: "defect", costUsd: 43.88 },
			{ kind: "task", costUsd: 129.05 },
			{ kind: "defect", costUsd: 22.67 },
		],
	});

	assert.equal(figures["defect-cost"], "$67");
});

test("defect cost with no row of the kind defect is $0", () => {
	const figures = figuresOfTotals({
		rows: [{ kind: "feature", costUsd: 496.4 }],
	});

	assert.equal(figures["defect-cost"], "$0");
});

test("rework time is rework.workingMs in hours", () => {
	const figures = figuresOfTotals({
		rework: { usage: [], workingMs: 10_424_058 },
	});

	assert.equal(figures["rework-time"], "2.9 h");
});

test("rework cost sums costUsd over rework.usage", () => {
	const figures = figuresOfTotals({
		rework: { usage: [{ costUsd: 19.61 }, { costUsd: 38.2 }], workingMs: 0 },
	});

	assert.equal(figures["rework-cost"], "$58");
});

test("the days of the pictures and of the figures are the day given", () => {
	const figures = figuresWith({ day: "2026-12-09" });

	assert.equal(figures["pictures-day"], "2026-12-09");
	assert.equal(figures["figures-day"], "2026-12-09");
});

test("two live sessions are enough for the Activity page's picture", () => {
	assert.doesNotThrow(() =>
		requireLiveSessions(sessionsIn("ended", "live", "live")),
	);
});

test("one live session is refused, and the refusal says how many are needed", () => {
	assert.throws(
		() => requireLiveSessions(sessionsIn("live", "ended", "dead")),
		/^Error: 1 of the sessions are live, and the Activity page's picture needs 2;/,
	);
});

test("no session at all is refused", () => {
	assert.throws(() => requireLiveSessions(sessionsIn()), /0 of the sessions/);
});

const allFigures: Figures = figuresWith({});

function pageWithMarks(text: (name: FigureName) => string): string {
	return FIGURE_NAMES.map(
		(name) =>
			`<p>${name}: <span class="x" data-figure="${name}">${text(name)}</span>.</p>\n`,
	).join("");
}

test("writing the figures changes the text of each mark and no other byte", () => {
	const page = pageWithMarks(() => "old");

	const written = writeFigures(page, allFigures);

	assert.equal(
		written.html,
		pageWithMarks((name) => allFigures[name]),
	);
});

test("writing the figures names each that changed, with its text before and after", () => {
	const page = pageWithMarks((name) =>
		name === "spent" ? "$1,145" : allFigures[name],
	);

	const written = writeFigures(page, allFigures);

	assert.deepEqual(written.changes, [
		{ name: "spent", before: "$1,145", after: "$0" },
	]);
});

test("writing the same figures again changes nothing and names none", () => {
	const page = pageWithMarks((name) => allFigures[name]);

	const written = writeFigures(page, allFigures);

	assert.equal(written.html, page);
	assert.deepEqual(written.changes, []);
});

test("the changes come in the order of the figures on the page's list", () => {
	const page = pageWithMarks(() => "old");

	const written = writeFigures(page, allFigures);

	assert.deepEqual(
		written.changes.map((change) => change.name),
		FIGURE_NAMES,
	);
});

test("a mark with nothing inside is written", () => {
	const page = pageWithMarks(() => "");

	const written = writeFigures(page, allFigures);

	assert.match(written.html, /data-figure="sessions">0</);
});

test("a mark missing from the page fails the writing and names it", () => {
	const page = pageWithMarks(() => "old").replace(
		'data-figure="defect-cost"',
		"",
	);

	assert.throws(
		() => writeFigures(page, allFigures),
		/the mark data-figure="defect-cost" 0 times, and it needs it once/,
	);
});

test("a mark that is on the page twice fails the writing and names it", () => {
	const page = `${pageWithMarks(() => "old")}<span data-figure="figures-day">x</span>`;

	assert.throws(
		() => writeFigures(page, allFigures),
		/the mark data-figure="figures-day" 2 times/,
	);
});

test("a mark that holds more than text fails the writing", () => {
	const page = pageWithMarks(() => "old").replace(
		'data-figure="sessions">old',
		'data-figure="sessions"><b>old</b>',
	);

	assert.throws(
		() => writeFigures(page, allFigures),
		/The mark data-figure="sessions" holds more than text/,
	);
});

test("the site's page has each mark once, with text alone inside", () => {
	const page = readFileSync(
		new URL("../../site/index.html", import.meta.url),
		"utf8",
	);

	assert.doesNotThrow(() => writeFigures(page, allFigures));
});
