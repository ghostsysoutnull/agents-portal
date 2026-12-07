import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";

// The feed's entries for a suggestion made and its state set. The rules are in
// docs/design/retrospective.md, "The Quality page and the feed, second part
// (AP-142)".

const noon = Temporal.Instant.from("2026-12-06T12:00:00Z");
const api: Actor = { kind: "api" };
const COMMIT = "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b";
const TEXT = "The brief says what a missing field gets.";

type Setup = PortalRecord & {
	readonly atMinute: (minutes: number) => void;
};

// The project AP with the sessions 1 and 2. Session 1 starts retrospective 1,
// whose work item is AP-1, makes the kind 1 and the suggestion 1.
function recordWithSuggestion(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.retrospectives.start({ project: "AP", session: 1 });
	record.retrospectives.makeKind({
		project: "AP",
		session: 1,
		name: "a rule with a gap",
		belongs: "a rule that leaves a case unsaid",
	});
	record.retrospectives.suggest({
		project: "AP",
		session: 1,
		text: TEXT,
		kind: 1,
	});
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function putIntoEffect(record: PortalRecord): void {
	record.retrospectives.setState({
		project: "AP",
		session: 1,
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
}

// Session 1 closes retrospective 1 and starts retrospective 2, which may judge
// what the first put into effect.
function nextRetrospective(record: PortalRecord): void {
	record.claims.finish({ item: "AP-1", session: 1 });
	record.retrospectives.start({ project: "AP", session: 1 });
}

function newestEntry(record: PortalRecord): object {
	const [entry] = record.activityFeed.getOf("AP");
	assert.ok(entry !== undefined);
	return withTimeAsText(entry);
}

function withTimeAsText(entry: FeedEntry): object {
	return { ...entry, at: entry.at.toString() };
}

test("a suggestion made is an entry with its session, its number and its whole text", () => {
	const record = recordWithSuggestion();

	assert.deepEqual(newestEntry(record), {
		at: noon.toString(),
		what: "suggestion-made",
		session: 1,
		suggestion: 1,
		text: TEXT,
	});
});

test("a suggestion put into effect is an entry with its state and its commit", () => {
	const record = recordWithSuggestion();
	record.atMinute(3);

	putIntoEffect(record);

	assert.deepEqual(newestEntry(record), {
		at: noon.add({ minutes: 3 }).toString(),
		what: "suggestion-state-set",
		session: 1,
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
});

for (const state of ["helped", "withdrawn"] as const) {
	test(`a suggestion judged ${state} is an entry with its state and why`, () => {
		const record = recordWithSuggestion();
		putIntoEffect(record);
		nextRetrospective(record);

		record.retrospectives.setState({
			project: "AP",
			session: 1,
			suggestion: 1,
			state,
			why: "The figure said so.",
		});

		assert.deepEqual(newestEntry(record), {
			at: noon.toString(),
			what: "suggestion-state-set",
			session: 1,
			suggestion: 1,
			state,
			why: "The figure said so.",
		});
	});
}

test("a suggestion put into effect with a commit the portal has recorded is not told as that commit's entry", () => {
	const record = recordWithSuggestion();
	record.commits.takeState(
		{
			project: "AP",
			commits: [
				{
					id: COMMIT,
					parents: [],
					message: "A change of the rules",
					author: "Ada Lovelace",
					at: noon,
				},
			],
			branches: [{ name: "main", tip: COMMIT }],
		},
		api,
	);

	putIntoEffect(record);

	assert.deepEqual(newestEntry(record), {
		at: noon.toString(),
		what: "suggestion-state-set",
		session: 1,
		suggestion: 1,
		state: "in-effect",
		commit: COMMIT,
	});
});

test("neither entry is in a work item's history", () => {
	const record = recordWithSuggestion();
	const historyBefore = record.workItems.getHistory("AP-1").length;

	putIntoEffect(record);

	assert.equal(record.workItems.getHistory("AP-1").length, historyBefore);
	assert.deepEqual(
		record.activityFeed
			.getOf("AP")
			.slice(0, 2)
			.map(({ what, item }) => [what, item]),
		[
			["suggestion-state-set", undefined],
			["suggestion-made", undefined],
		],
	);
});

test("a suggestion's entry is one of the feed's 50, and pushes the oldest out", () => {
	const record = recordWithSuggestion();
	for (let count = 0; count < 60; count++) {
		record.notes.add({ item: "AP-1", text: `Note ${count}.` }, api);
	}

	putIntoEffect(record);

	const feed = record.activityFeed.getOf("AP");
	assert.equal(feed.length, 50);
	assert.equal(feed[0]?.what, "suggestion-state-set");
	assert.equal(feed.at(-1)?.text, "Note 11.");
});
