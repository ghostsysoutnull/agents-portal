import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	RecentSession,
	SessionAnswer,
} from "../../src/pages/project-answer.ts";
import { RecentSessionsSection } from "../../src/pages/recent-sessions-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";

const asOf = "2026-12-04T14:00:00Z";
const startedAt = "2026-12-04T12:00:00Z";

function rowOf(recent: Partial<RecentSession>): string {
	const section = new RecentSessionsSection(new TimeText("UTC", asOf), "AP");
	return section.render([{ ...reportedSession, ...recent }]).toString();
}

const liveSession: SessionAnswer = {
	number: 7,
	agent: "Claude Code",
	startedAt,
	lastSignOfLife: "2026-12-04T13:23:06Z",
	state: "live",
};

const reportedSession: RecentSession = {
	session: liveSession,
	usage: [
		{
			model: "claude-opus-5-5",
			effort: "medium",
			inputTokens: 1000,
			outputTokens: 500,
			cacheReadTokens: 0,
			cacheCreationTokens: 0,
			costUsd: 3.52,
		},
	],
	time: { workingMs: 125 * 60_000 },
	lastReportAt: "2026-12-04T13:20:00Z",
};

test("a session that reported shows its tokens, money and working time", () => {
	const row = rowOf({});

	assert.match(
		row,
		/<td class="number"><span title="[^"]*">1,500<\/span><\/td><td class="number">\$3\.52<\/td><td class="number">2 h 5 min<\/td>/,
	);
});

test("money is marked as an estimate", () => {
	const row = rowOf({});

	assert.match(row, /<th class="number">Money \(estimate\)<\/th>/);
});

test("a session found dead reads found dead as a mark, with when it was last seen", () => {
	const row = rowOf({ session: { ...liveSession, state: "dead" } });

	assert.match(
		row,
		/<td><span class="mark red">found dead<\/span> last seen at 13:23:06<\/td>/,
	);
});

test("a session that handed off reads handed off as a mark, with when it did", () => {
	const row = rowOf({
		session: {
			...liveSession,
			state: "ended",
			endedAt: "2026-12-04T13:30:00Z",
		},
	});

	assert.match(
		row,
		/<td><span class="mark grey">handed off<\/span> at 13:30:00<\/td>/,
	);
});

test("a live session reads live as a mark", () => {
	const row = rowOf({});

	assert.match(row, /<td><span class="mark green">live<\/span><\/td>/);
});

test("a session with no last report reads no data, even with usage", () => {
	const { lastReportAt: _lastReportAt, ...unreported } = reportedSession;
	const section = new RecentSessionsSection(new TimeText("UTC", asOf), "AP");

	const row = section.render([unreported]).toString();

	assert.match(row, /<td class="muted" colspan="3">no data<\/td>/);
});
