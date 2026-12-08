import assert from "node:assert/strict";
import { test } from "node:test";
import type { Actor } from "../../src/record/event.ts";
import {
	commitId,
	main,
	recordWithTwoProjects,
	stateCommit,
} from "./commit-record.ts";

const sessionOne: Actor = { kind: "session", session: 1 };
const FIRST_COMMIT = commitId("c1");

test("a commit a session made is in that session's happened", () => {
	const record = recordWithTwoProjects();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.setTime("2026-12-05T09:05:00Z");
	record.takeState(
		[
			stateCommit(FIRST_COMMIT, [], {
				at: "2026-12-05T09:04:00Z",
				message: "AP-1: a change",
			}),
		],
		[main(FIRST_COMMIT)],
	);
	record.setTime("2026-12-05T09:06:00Z");

	const [first, second] = record.timeline.getOf("AP", 2).sessions;

	assert.deepEqual(
		[
			first?.happened.map(({ what, commit }) => [what, commit]),
			second?.happened.map(({ what }) => what),
		],
		[[["commit-recorded", FIRST_COMMIT]], []],
	);
});

test("two entries of one moment are in the order they were recorded", () => {
	const record = recordWithTwoProjects();
	record.setTime("2026-12-05T09:05:00Z");
	record.claims.begin({ item: "AP-1", session: 1 });
	record.notes.add({ item: "AP-1", text: "A remark." }, sessionOne);
	record.notes.add({ item: "AP-2", text: "Another." }, sessionOne);

	const [first] = record.timeline.getOf("AP", 2).sessions;

	assert.deepEqual(
		first?.happened.map(({ what, item }) => [what, item]),
		[
			["item-claimed", "AP-1"],
			["note-added", "AP-1"],
			["note-added", "AP-2"],
		],
	);
});

test("an unknown project has no timeline", () => {
	const record = recordWithTwoProjects();

	assert.throws(() => record.timeline.getOf("NOPE", 2), /NOPE/);
});

test("a session found dead has no lane, and one silent for less has", () => {
	const record = recordWithTwoProjects();

	record.setTime("2026-12-05T09:29:00Z");
	const silentLess = record.timeline.getOf("AP", 2).sessions.length;
	record.setTime("2026-12-05T09:31:00Z");
	const silentMore = record.timeline.getOf("AP", 2).sessions.length;

	assert.deepEqual([silentLess, silentMore], [2, 0]);
});
