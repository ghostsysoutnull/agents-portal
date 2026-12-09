import assert from "node:assert/strict";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { FIGURE_NAMES } from "../../tools/site-figures.ts";
import {
	type Api,
	type Ask,
	findBotName,
	type Refresh,
	refreshFigures,
} from "../../tools/site-refresh.ts";

const ADDRESS = "http://127.0.0.1:4999";
const SESSIONS = `${ADDRESS}/api/projects/AP/sessions`;
const TOTALS = `${ADDRESS}/api/projects/AP/totals`;
const ACTIVITY = `${ADDRESS}/api/projects/AP/activity`;
const WAIT_MS = 50;

const PAGE = FIGURE_NAMES.map(
	(name) => `<p><span data-figure="${name}">old</span> ${name}</p>\n`,
).join("");

const totals = {
	usage: [{ costUsd: 1152.3 }],
	itemsDone: 180,
	time: { workingMs: 164_455_649, defectWorkingMs: 12_790_679 },
	defects: [{ cause: "AP-4" }, {}],
	faultsCaught: 1238,
	rows: [{ kind: "defect", costUsd: 66.55 }],
	rework: { usage: [{ costUsd: 57.8 }], workingMs: 10_424_058 },
	weeks: [],
};
const sessions = {
	sessions: [{ state: "live" }, { state: "live" }, { state: "ended" }],
};

let folder: string;
let refresh: Refresh;
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "site-refresh-test-"));
	refresh = {
		address: ADDRESS,
		day: "2026-12-08",
		page: join(folder, "index.html"),
		newPage: join(folder, "new-index.html"),
	};
	writeFileSync(refresh.page, PAGE);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function apiAsking(ask: Ask): Api {
	return { ask, waitMs: WAIT_MS };
}

function portalAnswering(answers: Record<string, Response>): Api {
	return apiAsking((address) =>
		Promise.resolve(
			answers[address] ?? new Response("not found", { status: 404 }),
		),
	);
}

function portalWith(
	answers: { totals?: unknown; sessions?: unknown } = {},
): Api {
	return portalAnswering({
		[TOTALS]: Response.json(answers.totals ?? totals),
		[SESSIONS]: Response.json(answers.sessions ?? sessions),
	});
}

function assertNothingWritten(): void {
	assert.equal(existsSync(refresh.newPage), false);
	assert.equal(readFileSync(refresh.page, "utf8"), PAGE);
}

test("refreshing writes the new page with the figures of the two answers", async () => {
	await refreshFigures(refresh, portalWith());

	const written = readFileSync(refresh.newPage, "utf8");
	assert.match(written, /data-figure="sessions">3</);
	assert.match(written, /data-figure="items-done">180</);
	assert.match(written, /data-figure="spent">\$1,152</);
	assert.match(written, /data-figure="working-time">45\.7 h</);
	assert.match(written, /data-figure="defects">2</);
	assert.match(written, /data-figure="defects-with-cause">1</);
	assert.match(written, /data-figure="faults-caught">1,238</);
	assert.match(written, /data-figure="defect-time">3\.6 h</);
	assert.match(written, /data-figure="defect-cost">\$67</);
	assert.match(written, /data-figure="rework-time">2\.9 h</);
	assert.match(written, /data-figure="rework-cost">\$58</);
	assert.match(written, /data-figure="pictures-day">2026-12-08</);
	assert.match(written, /data-figure="figures-day">2026-12-08</);
});

test("refreshing leaves the given page as it was", async () => {
	await refreshFigures(refresh, portalWith());

	assert.equal(readFileSync(refresh.page, "utf8"), PAGE);
});

test("refreshing answers the figures that changed", async () => {
	const changes = await refreshFigures(refresh, portalWith());

	assert.deepEqual(changes[0], {
		name: "sessions",
		before: "old",
		after: "3",
	});
	assert.equal(changes.length, FIGURE_NAMES.length);
});

test("a portal that does not answer fails the refresh, names its address and writes nothing", async () => {
	const silent: Ask = () => Promise.reject(new TypeError("fetch failed"));

	await assert.rejects(
		refreshFigures(refresh, apiAsking(silent)),
		new RegExp(
			`^Error: The portal does not answer at ${SESSIONS} \\(fetch failed\\)`,
		),
	);
	assertNothingWritten();
});

// Answers only when the run gives up on it, as fetch does.
const hanging: Ask = (_address, init) =>
	new Promise((_answer, fail) => {
		init.signal?.addEventListener("abort", () => fail(init.signal?.reason));
	});

test("a portal that hangs fails the refresh once the wait is over, and writes nothing", async () => {
	await assert.rejects(
		refreshFigures(refresh, apiAsking(hanging)),
		new RegExp(
			`^Error: The portal does not answer at ${SESSIONS} \\(no answer in 0\\.05 seconds\\)`,
		),
	);
	assertNothingWritten();
});

test("totals of another shape fail the refresh, naming the address and the field", async () => {
	const portal = portalWith({ totals: { ...totals, time: {} } });

	await assert.rejects(
		refreshFigures(refresh, portal),
		new RegExp(
			`^Error: ${TOTALS} answered with another shape than this code reads: time\\.workingMs is not as expected \\(Invalid input: expected number, received undefined\\), time\\.defectWorkingMs is not as expected`,
		),
	);
	assertNothingWritten();
});

test("sessions of another shape fail the refresh, naming the address and the field", async () => {
	const portal = portalWith({ sessions: { sessions: [{ state: 3 }] } });

	await assert.rejects(
		refreshFigures(refresh, portal),
		new RegExp(
			`^Error: ${SESSIONS} answered with another shape than this code reads: sessions\\.0\\.state is not as expected`,
		),
	);
	assertNothingWritten();
});

test("an answer that is not JSON fails the refresh, naming the address", async () => {
	const portal = portalAnswering({
		[SESSIONS]: new Response("<html>a page</html>"),
	});

	await assert.rejects(
		refreshFigures(refresh, portal),
		new RegExp(`^Error: ${SESSIONS} answered with something that is not JSON;`),
	);
	assertNothingWritten();
});

test("sessions answering anything but 200 fails the refresh and writes nothing", async () => {
	const portal = portalAnswering({ [TOTALS]: Response.json(totals) });

	await assert.rejects(
		refreshFigures(refresh, portal),
		new RegExp(`^Error: ${SESSIONS} answered 404;`),
	);
	assertNothingWritten();
});

test("totals answering anything but 200 fails the refresh and writes nothing", async () => {
	const portal = portalAnswering({
		[SESSIONS]: Response.json(sessions),
		[TOTALS]: new Response("broken", { status: 500 }),
	});

	await assert.rejects(
		refreshFigures(refresh, portal),
		new RegExp(`^Error: ${TOTALS} answered 500;`),
	);
	assertNothingWritten();
});

test("fewer than two live sessions fail the refresh and write nothing", async () => {
	const portal = portalWith({
		sessions: { sessions: [{ state: "live" }, { state: "dead" }] },
	});

	await assert.rejects(
		refreshFigures(refresh, portal),
		/1 of the sessions are live/,
	);
	assertNothingWritten();
});

test("a page with a mark missing fails the refresh and writes nothing", async () => {
	writeFileSync(refresh.page, PAGE.replace('data-figure="spent"', ""));

	await assert.rejects(
		refreshFigures(refresh, portalWith()),
		/data-figure="spent" 0 times/,
	);
	assert.equal(existsSync(refresh.newPage), false);
});

test("a connected Telegram gives the bot's name", async () => {
	const portal = portalAnswering({
		[ACTIVITY]: Response.json({
			telegram: { connected: true, on: true, bot: "portal_bot" },
		}),
	});

	assert.equal(await findBotName(ADDRESS, portal), "portal_bot");
});

test("a Telegram that is not connected gives no bot name", async () => {
	const portal = portalAnswering({
		[ACTIVITY]: Response.json({ telegram: { connected: false, on: false } }),
	});

	assert.equal(await findBotName(ADDRESS, portal), undefined);
});

test("an Activity answer that is refused fails the reading, naming the address", async () => {
	const portal = portalAnswering({
		[ACTIVITY]: new Response("broken", { status: 500 }),
	});

	await assert.rejects(
		findBotName(ADDRESS, portal),
		new RegExp(`^Error: ${ACTIVITY} answered 500;`),
	);
});

test("an Activity answer without telegram fails the reading, naming the field", async () => {
	const portal = portalAnswering({ [ACTIVITY]: Response.json({}) });

	await assert.rejects(
		findBotName(ADDRESS, portal),
		new RegExp(
			`^Error: ${ACTIVITY} answered with another shape than this code reads: telegram is not as expected`,
		),
	);
});

test("an Activity answer that does not come fails the reading, naming the address", async () => {
	const silent: Ask = () => Promise.reject(new TypeError("fetch failed"));

	await assert.rejects(
		findBotName(ADDRESS, apiAsking(silent)),
		new RegExp(`^Error: The portal does not answer at ${ACTIVITY}`),
	);
});
