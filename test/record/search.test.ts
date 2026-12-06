import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const noonText = "2026-12-04T12:00:00Z";
const api: Actor = { kind: "api" };

type NewItem = {
	readonly project?: string;
	readonly kind?: WorkItemKind;
	readonly title: string;
	readonly description?: string;
};

type Setup = PortalRecord & {
	// Creates a work item, a task of the project AP unless said otherwise, and
	// answers its id.
	readonly create: (item: NewItem) => string;
	readonly addNote: (item: string, text: string) => void;
	// A new session of the project AP hands off at once. Answers its number.
	readonly handOff: (parts: {
		done?: string;
		left?: string;
		learned?: string;
	}) => number;
	// The matches of a search in the project AP, a handoff's time as text.
	readonly searchAp: (
		text: string,
		narrowing?: { kind?: WorkItemKind; status?: "open" | "started" | "done" },
	) => { matches: readonly object[]; notShown: number };
	// The ids of the work items of the project AP that a text filter keeps.
	readonly filterAp: (text: string) => readonly string[];
};

// The projects AP and XY, with no work item, session or handoff. Every event
// is of one moment, so no order here comes from a time.
function emptyRecord(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	return {
		...record,
		create: ({ project = "AP", kind = "task", title, description = "" }) =>
			record.workItems.create({ project, kind, title, description }, api),
		addNote: (item, text) => {
			record.notes.add({ item, text }, api);
		},
		handOff: ({ done = "", left = "", learned = "" }) => {
			const session = record.sessions.open({
				project: "AP",
				agent: "Claude Code",
			});
			record.handoffs.record({
				project: "AP",
				session,
				done,
				left,
				learned,
				itemsDone: [],
				itemsLeft: [],
			});
			return session;
		},
		searchAp: (text, narrowing = {}) => {
			const { matches, notShown } = record.search.find({
				project: "AP",
				text,
				...narrowing,
			});
			return { matches: matches.map(withTimeAsText), notShown };
		},
		filterAp: (text) =>
			record.search
				.findWorkItems({ project: "AP", text })
				.map((workItem) => workItem.id),
	};
}

function withTimeAsText(match: object): object {
	return "at" in match ? { ...match, at: String(match.at) } : match;
}

type Found = { readonly where: string; readonly line: string };

function taskMatch(item: string, title: string, found: Found) {
	return { item, kind: "task", status: "open", title, ...found };
}

test("a word of a title finds the work item, with its id, kind, status and title", () => {
	const setup = emptyRecord();
	setup.create({ title: "The briefing names the slice" });
	setup.create({ kind: "defect", title: "A claim is lost" });

	assert.deepEqual(setup.searchAp("claim"), {
		matches: [
			{
				item: "AP-2",
				kind: "defect",
				status: "open",
				title: "A claim is lost",
				where: "title",
				line: "A claim is lost",
			},
		],
		notShown: 0,
	});
});

test("a word of a description finds the work item, with the line that holds it", () => {
	const setup = emptyRecord();
	setup.create({
		title: "The Item page",
		description:
			"What a page shows.\n\n  You get: the cost of a work item.  \nMore: a doc.",
	});

	assert.deepEqual(setup.searchAp("cost").matches, [
		taskMatch("AP-1", "The Item page", {
			where: "description",
			line: "You get: the cost of a work item.",
		}),
	]);
});

test("a word of a note finds the work item, with the line of the note", () => {
	const setup = emptyRecord();
	setup.create({ title: "The Item page" });
	setup.addNote(
		"AP-1",
		"Seen on the real record.\r\nThe totals row had no model.",
	);

	assert.deepEqual(setup.searchAp("totals").matches, [
		taskMatch("AP-1", "The Item page", {
			where: "note",
			line: "The totals row had no model.",
		}),
	]);
});

test("a work item is one match: its title before its description, its description before its notes", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page of cost", description: "The cost is shown." });
	setup.create({ title: "A page", description: "The cost is shown." });
	setup.create({ title: "Another page" });
	setup.addNote("AP-1", "The cost was wrong.");
	setup.addNote("AP-2", "The cost was wrong.");
	setup.addNote("AP-3", "The cost was wrong.");

	assert.deepEqual(setup.searchAp("cost").matches, [
		taskMatch("AP-1", "A page of cost", {
			where: "title",
			line: "A page of cost",
		}),
		taskMatch("AP-2", "A page", {
			where: "description",
			line: "The cost is shown.",
		}),
		taskMatch("AP-3", "Another page", {
			where: "note",
			line: "The cost was wrong.",
		}),
	]);
});

test("of several lines of a description that match, the first from the top is the match", () => {
	const setup = emptyRecord();
	setup.create({
		title: "A page",
		description: "Nothing here.\nThe first cost.\nThe second cost.",
	});

	assert.deepEqual(setup.searchAp("cost").matches, [
		taskMatch("AP-1", "A page", {
			where: "description",
			line: "The first cost.",
		}),
	]);
});

test("of several notes that match, the oldest is the match", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	setup.addNote("AP-1", "Nothing here.");
	setup.addNote("AP-1", "The older cost.");
	setup.addNote("AP-1", "The newer cost.");

	assert.deepEqual(setup.searchAp("cost").matches, [
		taskMatch("AP-1", "A page", { where: "note", line: "The older cost." }),
	]);
});

test("a line matches when it holds every word, in any order and as parts of its words", () => {
	const setup = emptyRecord();
	setup.create({ title: "An empty handoff reads none" });
	setup.create({ title: "An empty briefing" });

	assert.deepEqual(setup.searchAp("none hand").matches, [
		taskMatch("AP-1", "An empty handoff reads none", {
			where: "title",
			line: "An empty handoff reads none",
		}),
	]);
});

test("a line that holds only some of the words does not match", () => {
	const setup = emptyRecord();
	setup.create({ title: "An empty handoff" });

	assert.deepEqual(setup.searchAp("empty briefing"), {
		matches: [],
		notShown: 0,
	});
});

test("words on two lines of one description do not match", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page", description: "The cost.\nThe time." });

	assert.deepEqual(setup.searchAp("cost time").matches, []);
	assert.deepEqual(setup.filterAp("cost time"), []);
});

test("words in the title and in the description of one work item do not match together", () => {
	const setup = emptyRecord();
	setup.create({ title: "The cost", description: "The time." });

	assert.deepEqual(setup.searchAp("cost time").matches, []);
});

test("letters are compared with no regard to capitals, in the text and in the line", () => {
	const setup = emptyRecord();
	setup.create({ title: "The Item Page" });

	assert.equal(setup.searchAp("item PAGE").matches.length, 1);
});

test("a letter with an accent is not the letter without it", () => {
	const setup = emptyRecord();
	setup.create({ title: "A café" });

	assert.deepEqual(setup.searchAp("cafe").matches, []);
	assert.equal(setup.searchAp("CAFÉ").matches.length, 1);
});

test("the search text is split into words at any white space, and white space around it counts for nothing", () => {
	const setup = emptyRecord();
	setup.create({ title: "An empty handoff reads none" });

	assert.equal(setup.searchAp("  none\t\nempty  ").matches.length, 1);
	assert.deepEqual(setup.filterAp("  none\t\nempty  "), ["AP-1"]);
});

test("a search that finds nothing answers no match and nothing not shown", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	setup.handOff({ done: "- Nothing." });

	assert.deepEqual(setup.searchAp("zebra"), { matches: [], notShown: 0 });
});

test("the work items' matches are in the order the work items were created, whatever the order of open work", () => {
	const setup = emptyRecord();
	setup.create({ title: "A first page" });
	setup.create({ title: "No match" });
	setup.create({ title: "A third page" });
	setup.workItems.setOrder({ project: "AP", items: ["AP-3"] }, api);

	assert.deepEqual(setup.searchAp("page").matches, [
		taskMatch("AP-1", "A first page", { where: "title", line: "A first page" }),
		taskMatch("AP-3", "A third page", { where: "title", line: "A third page" }),
	]);
});

test("a match has the status the work item has now", () => {
	const setup = emptyRecord();
	setup.create({ title: "A started page" });
	setup.create({ title: "A done page" });
	const session = setup.sessions.open({
		project: "AP",
		agent: "Claude Code",
	});
	setup.claims.begin({ item: "AP-2", session });
	setup.claims.finish({ item: "AP-2", session });
	setup.claims.begin({ item: "AP-1", session });

	assert.deepEqual(setup.searchAp("page").matches, [
		{
			...taskMatch("AP-1", "A started page", {
				where: "title",
				line: "A started page",
			}),
			status: "started",
		},
		{
			...taskMatch("AP-2", "A done page", {
				where: "title",
				line: "A done page",
			}),
			status: "done",
		},
	]);
});

test("a match has the title and the kind the work item has now, and the old title is not found", () => {
	const setup = emptyRecord();
	setup.create({ title: "The old words" });
	setup.workItems.edit(
		{ item: "AP-1", title: "The new words", kind: "feature" },
		api,
	);

	assert.deepEqual(setup.searchAp("old").matches, []);
	assert.deepEqual(setup.searchAp("new").matches, [
		{
			...taskMatch("AP-1", "The new words", {
				where: "title",
				line: "The new words",
			}),
			kind: "feature",
		},
	]);
});

test("a word of a handoff's part finds the handoff, with its session, its time, the part and the line", () => {
	const setup = emptyRecord();
	const session = setup.handOff({
		done: "- The page was built.",
		left: "- Next: the search.\n  - Watch out: the cap.  ",
		learned: "- Nothing.",
	});

	assert.deepEqual(setup.searchAp("cap").matches, [
		{ session, at: noonText, where: "left", line: "- Watch out: the cap." },
	]);
	assert.deepEqual(setup.searchAp("built").matches, [
		{ session, at: noonText, where: "done", line: "- The page was built." },
	]);
	assert.deepEqual(setup.searchAp("nothing").matches, [
		{ session, at: noonText, where: "learned", line: "- Nothing." },
	]);
});

test("a handoff is one match: done before left, left before learned, each from the top", () => {
	const setup = emptyRecord();
	const first = setup.handOff({
		done: "- A cost in done.",
		left: "- A cost in left.",
		learned: "- A cost in learned.",
	});
	const second = setup.handOff({
		left: "- Nothing.\n- A first cost in left.\n- A second cost in left.",
		learned: "- A cost in learned.",
	});
	const third = setup.handOff({ learned: "- A cost in learned." });

	assert.deepEqual(setup.searchAp("cost").matches, [
		{
			session: third,
			at: noonText,
			where: "learned",
			line: "- A cost in learned.",
		},
		{
			session: second,
			at: noonText,
			where: "left",
			line: "- A first cost in left.",
		},
		{ session: first, at: noonText, where: "done", line: "- A cost in done." },
	]);
});

test("the handoffs' matches come after the work items', newest handoff first", () => {
	const setup = emptyRecord();
	const older = setup.handOff({ done: "- The page, first." });
	setup.create({ title: "A page" });
	const newer = setup.handOff({ done: "- The page, again." });

	assert.deepEqual(setup.searchAp("page").matches, [
		taskMatch("AP-1", "A page", { where: "title", line: "A page" }),
		{ session: newer, at: noonText, where: "done", line: "- The page, again." },
		{ session: older, at: noonText, where: "done", line: "- The page, first." },
	]);
});

test("a note that a handoff leaves on a work item is found as a note of the work item", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	const session = setup.sessions.open({
		project: "AP",
		agent: "Claude Code",
	});
	setup.claims.begin({ item: "AP-1", session });
	setup.handoffs.record({
		project: "AP",
		session,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [{ item: "AP-1", text: "Half built: the zebra is missing." }],
	});

	assert.deepEqual(setup.searchAp("zebra").matches, [
		{
			...taskMatch("AP-1", "A page", {
				where: "note",
				line: "Half built: the zebra is missing.",
			}),
			status: "started",
		},
	]);
});

test("exactly 20 matches are all answered, with nothing not shown", () => {
	const setup = emptyRecord();
	for (let created = 1; created <= 20; created++) {
		setup.create({ title: `Page ${created}` });
	}

	const { matches, notShown } = setup.searchAp("page");

	assert.equal(matches.length, 20);
	assert.equal(notShown, 0);
});

test("of more than 20 matches the first 20 are answered, and the rest are counted", () => {
	const setup = emptyRecord();
	for (let created = 1; created <= 19; created++) {
		setup.create({ title: `Page ${created}` });
	}
	setup.handOff({ done: "- The page, first." });
	setup.handOff({ done: "- The page, again." });
	const newer = setup.handOff({ done: "- The page, once more." });

	const { matches, notShown } = setup.searchAp("page");

	assert.equal(matches.length, 20);
	assert.deepEqual(
		matches[18],
		taskMatch("AP-19", "Page 19", { where: "title", line: "Page 19" }),
	);
	assert.deepEqual(matches[19], {
		session: newer,
		at: noonText,
		where: "done",
		line: "- The page, once more.",
	});
	assert.equal(notShown, 2);
});

test("a kind narrows the search to the work items of that kind, and leaves the handoffs out", () => {
	const setup = emptyRecord();
	setup.create({ kind: "feature", title: "A page to build" });
	setup.create({ kind: "defect", title: "A page is wrong" });
	setup.handOff({ done: "- The page was built." });

	assert.deepEqual(setup.searchAp("page", { kind: "defect" }), {
		matches: [
			{
				...taskMatch("AP-2", "A page is wrong", {
					where: "title",
					line: "A page is wrong",
				}),
				kind: "defect",
			},
		],
		notShown: 0,
	});
});

test("a status narrows the search to the work items of that status, and leaves the handoffs out", () => {
	const setup = emptyRecord();
	setup.create({ title: "An open page" });
	setup.create({ title: "A started page" });
	const session = setup.sessions.open({
		project: "AP",
		agent: "Claude Code",
	});
	setup.claims.begin({ item: "AP-2", session });
	setup.handOff({ done: "- The page was built." });

	assert.deepEqual(setup.searchAp("page", { status: "open" }), {
		matches: [
			taskMatch("AP-1", "An open page", {
				where: "title",
				line: "An open page",
			}),
		],
		notShown: 0,
	});
});

test("a kind and a status together narrow the search to the work items of both", () => {
	const setup = emptyRecord();
	setup.create({ kind: "defect", title: "An open page is wrong" });
	setup.create({ kind: "defect", title: "A started page is wrong" });
	setup.create({ kind: "feature", title: "An open page to build" });
	const session = setup.sessions.open({
		project: "AP",
		agent: "Claude Code",
	});
	setup.claims.begin({ item: "AP-2", session });

	assert.deepEqual(
		setup.searchAp("page", { kind: "defect", status: "open" }).matches,
		[
			{
				...taskMatch("AP-1", "An open page is wrong", {
					where: "title",
					line: "An open page is wrong",
				}),
				kind: "defect",
			},
		],
	);
});

test("the matches not shown are counted after the narrowing", () => {
	const setup = emptyRecord();
	for (let created = 1; created <= 22; created++) {
		setup.create({ kind: "defect", title: `A page is wrong ${created}` });
		setup.create({ kind: "feature", title: `A page to build ${created}` });
	}

	const { matches, notShown } = setup.searchAp("page", { kind: "defect" });

	assert.equal(matches.length, 20);
	assert.equal(notShown, 2);
});

test("a search finds nothing of another project, also when the ids have the same numbers", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page of AP" });
	setup.create({
		project: "XY",
		title: "A page of XY",
		description: "A zebra.",
	});
	setup.notes.add({ item: "XY-1", text: "A zebra, noted." }, api);

	assert.deepEqual(setup.searchAp("zebra").matches, []);
	assert.deepEqual(setup.filterAp("zebra"), []);
	assert.deepEqual(setup.searchAp("page").matches, [
		taskMatch("AP-1", "A page of AP", { where: "title", line: "A page of AP" }),
	]);
	assert.deepEqual(
		setup.search.find({ project: "XY", text: "zebra" }).matches,
		[
			taskMatch("XY-1", "A page of XY", {
				where: "description",
				line: "A zebra.",
			}),
		],
	);
	assert.deepEqual(
		setup.search
			.findWorkItems({ project: "XY", text: "page" })
			.map((workItem) => workItem.id),
		["XY-1"],
	);
});

test("a search in a project that does not exist cannot be made", () => {
	const setup = emptyRecord();

	assert.throws(
		() => setup.search.find({ project: "NO", text: "page" }),
		UnknownProjectError,
	);
});

test("a search records nothing", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	const eventsBefore = setup.log.getEvents("AP").length;

	setup.searchAp("page");
	setup.filterAp("page");

	assert.equal(setup.log.getEvents("AP").length, eventsBefore);
});

test("the text filter keeps the work items found by their title, their description or a note, in the order created", () => {
	const setup = emptyRecord();
	setup.create({ title: "A zebra page" });
	setup.create({ title: "No match" });
	setup.create({ title: "A page", description: "First line.\nA zebra here." });
	setup.create({ title: "Another page" });
	setup.addNote("AP-4", "A zebra, noted.");
	setup.handOff({ done: "- A zebra in a handoff." });
	setup.workItems.setOrder({ project: "AP", items: ["AP-4"] }, api);

	assert.deepEqual(setup.filterAp("zebra"), ["AP-1", "AP-3", "AP-4"]);
});

test("the text filter answers whole work items, and is not capped", () => {
	const setup = emptyRecord();
	for (let created = 1; created <= 25; created++) {
		setup.create({ title: `Page ${created}` });
	}

	const kept = setup.search.findWorkItems({ project: "AP", text: "page" });

	assert.equal(kept.length, 25);
	assert.deepEqual(kept[0], setup.workItems.get("AP-1"));
});

test("the text filter of a project that does not exist cannot be made", () => {
	const setup = emptyRecord();

	assert.throws(
		() => setup.search.findWorkItems({ project: "NO", text: "page" }),
		UnknownProjectError,
	);
});

test("a closing note is searched as a note of its work item", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	const session = setup.sessions.open({ project: "AP", agent: "Claude Code" });
	setup.claims.begin({ item: "AP-1", session });
	setup.claims.finish({
		item: "AP-1",
		session,
		closingNote: "The page is built.\nChecked: the zebra is drawn.",
	});

	assert.deepEqual(setup.searchAp("zebra").matches, [
		{
			...taskMatch("AP-1", "A page", {
				where: "note",
				line: "Checked: the zebra is drawn.",
			}),
			status: "done",
		},
	]);
});

test("a finding is not searched", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page" });
	setup.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			countsAgainst: "main",
			text: "The zebra was missing.",
		},
		api,
	);

	assert.deepEqual(setup.searchAp("zebra").matches, []);
	assert.deepEqual(setup.filterAp("zebra"), []);
});

test("a handoff of another project is not found", () => {
	const setup = emptyRecord();
	const session = setup.sessions.open({ project: "XY", agent: "Claude Code" });
	setup.handoffs.record({
		project: "XY",
		session,
		done: "- A zebra in XY.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});

	assert.deepEqual(setup.searchAp("zebra").matches, []);
	assert.equal(
		setup.search.find({ project: "XY", text: "zebra" }).matches.length,
		1,
	);
});

test("words on two lines of one part of a handoff do not match", () => {
	const setup = emptyRecord();
	setup.handOff({ done: "- The cost.\n- The time." });

	assert.deepEqual(setup.searchAp("cost time").matches, []);
	assert.equal(setup.searchAp("time").matches.length, 1);
});

test("words in two parts of one handoff do not match together", () => {
	const setup = emptyRecord();
	setup.handOff({ done: "- The cost.", left: "- The time." });

	assert.deepEqual(setup.searchAp("cost time").matches, []);
});

test("a word is taken as it is written: its signs stand for themselves", () => {
	const setup = emptyRecord();
	setup.create({ title: "It is 100% done_now (a.b)" });
	setup.create({ title: "A page of 1000 lines" });

	assert.deepEqual(setup.filterAp("100%"), ["AP-1"]);
	assert.deepEqual(setup.filterAp("a.b"), ["AP-1"]);
	assert.deepEqual(setup.filterAp("(a"), ["AP-1"]);
	assert.deepEqual(setup.filterAp("done_"), ["AP-1"]);
	assert.deepEqual(setup.filterAp("1.0"), []);
	assert.deepEqual(setup.filterAp("pa.e"), []);
	assert.deepEqual(setup.filterAp("100_"), []);
	assert.deepEqual(setup.filterAp("pag*"), []);
	assert.deepEqual(setup.filterAp("p%e"), []);
	assert.deepEqual(setup.searchAp(".*").matches, []);
});

test("the text filter does not keep a work item whose words are split over its title and its description", () => {
	const setup = emptyRecord();
	setup.create({ title: "The cost", description: "The time." });
	setup.addNote("AP-1", "The money.");

	assert.deepEqual(setup.filterAp("cost time"), []);
	assert.deepEqual(setup.filterAp("time money"), []);
});

test("a description is searched as it is now, and its old words are not found", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page", description: "The old zebra." });
	setup.workItems.edit({ item: "AP-1", description: "The new giraffe." }, api);

	assert.deepEqual(setup.searchAp("zebra").matches, []);
	assert.deepEqual(setup.filterAp("zebra"), []);
	assert.deepEqual(setup.searchAp("giraffe").matches, [
		taskMatch("AP-1", "A page", {
			where: "description",
			line: "The new giraffe.",
		}),
	]);
});

test("a text with no word finds nothing in the record", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page", description: "A line." });
	setup.handOff({ done: "- Nothing." });

	for (const text of ["", "   ", " \t\r\n\u00a0"]) {
		assert.deepEqual(setup.searchAp(text), { matches: [], notShown: 0 });
		assert.deepEqual(setup.filterAp(text), []);
	}
});

test("a match in a title with white space around it has the title as it is, and the line without that white space", () => {
	const setup = emptyRecord();
	setup.create({ title: "  A zebra page " });

	assert.deepEqual(setup.searchAp("zebra").matches, [
		taskMatch("AP-1", "  A zebra page ", {
			where: "title",
			line: "A zebra page",
		}),
	]);
});

test("a carriage return alone is a line break too", () => {
	const setup = emptyRecord();
	setup.create({ title: "A page", description: "The cost.\rThe time." });

	assert.deepEqual(setup.searchAp("cost time").matches, []);
	assert.deepEqual(setup.searchAp("time").matches, [
		taskMatch("AP-1", "A page", { where: "description", line: "The time." }),
	]);
});

test("a no-break space splits the search text into words as any white space does", () => {
	const setup = emptyRecord();
	setup.create({ title: "An empty handoff reads none" });

	assert.equal(setup.searchAp("none\u00a0empty").matches.length, 1);
});
