import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../src/api/portal-record.ts";
import { assembleRecord } from "../src/main.ts";
import type { Actor } from "../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const twoMinutes = Temporal.Duration.from({ minutes: 2 });
const api: Actor = { kind: "api" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the task AP-1, and the sessions 1 and 2, both opened at
// noon. Session 1 holds AP-1 since noon.
function recordWith(silenceLimit?: Temporal.Duration): Setup {
	let now = noon;
	const clock = { now: () => now };
	const database = new DatabaseSync(":memory:");
	const record =
		silenceLimit === undefined
			? assembleRecord(database, clock)
			: assembleRecord(database, clock, silenceLimit);
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first task", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: "AP-1", session: 1 });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function heldIn({ claims }: Setup) {
	return claims.getHeld("AP").map(({ item, session }) => ({ item, session }));
}

test("a record assembled without a silence limit takes 30 minutes", () => {
	const record = recordWith();

	record.atMinute(29);
	const before = record.sessions.get("AP", 1).state;
	record.atMinute(30);
	const after = record.sessions.get("AP", 1).state;

	assert.deepEqual([before, after], ["live", "dead"]);
});

test("with a limit of 2 minutes, a session silent for less is live", () => {
	const record = recordWith(twoMinutes);

	record.atMinute(1);

	assert.equal(record.sessions.get("AP", 1).state, "live");
});

test("with a limit of 2 minutes, a session silent for 2 minutes is dead", () => {
	const record = recordWith(twoMinutes);

	record.atMinute(2);

	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

test("with a limit of 2 minutes, a session silent for 2 minutes holds no claim", () => {
	const record = recordWith(twoMinutes);

	record.atMinute(2);

	assert.deepEqual(heldIn(record), []);
});

test("with a limit of 2 minutes, the work item of a session silent for 2 minutes is free for another", () => {
	const record = recordWith(twoMinutes);
	record.atMinute(2);

	record.claims.begin({ item: "AP-1", session: 2 });

	assert.deepEqual(heldIn(record), [{ item: "AP-1", session: 2 }]);
});

test("with a limit of 2 minutes, a session that calls again after 2 minutes came back", () => {
	const record = recordWith(twoMinutes);
	record.atMinute(2);

	const answer = record.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: true });
});

test("with a limit of 2 minutes, a briefing names a session silent for 2 minutes", () => {
	const record = recordWith(twoMinutes);
	record.atMinute(1);
	record.signsOfLife.record({ project: "AP", session: 2 });

	record.atMinute(2);

	const dead = record.briefings.get("AP").deadSessions;
	assert.deepEqual(
		dead.map(({ session }) => session),
		[1],
	);
});

test("with a limit of 2 minutes, a briefing does not name a session found dead before the last handoff", () => {
	const record = recordWith(twoMinutes);
	record.atMinute(1);
	record.signsOfLife.record({ project: "AP", session: 2 });
	record.atMinute(2);
	record.signsOfLife.record({ project: "AP", session: 2 });

	// Session 1 was found dead at 12:02, a minute before this handoff.
	record.atMinute(3);
	record.handoffs.record({
		project: "AP",
		session: 2,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	assert.deepEqual(record.briefings.get("AP").deadSessions, []);
});
