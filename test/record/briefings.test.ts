import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Briefings } from "../../src/record/briefings.ts";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Handoffs } from "../../src/record/handoffs.ts";
import { Projects } from "../../src/record/projects.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const session: Actor = { kind: "session", session: 7 };
const anotherSession: Actor = { kind: "session", session: 8 };

type Setup = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly briefings: Briefings;
};

function recordWithTwoProjects(): Setup {
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => noon });
	const projects = new Projects(log, readingsOf(log));
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	const claims = new Claims({
		log,
		workItems,
		sessions,
		readings: readingsOf(log),
	});
	const handoffs = new Handoffs({ log, workItems, sessions, claims });
	return {
		log,
		workItems,
		briefings: new Briefings({ workItems, claims, handoffs, sessions }),
	};
}

function createItems(workItems: WorkItems, count: number): string[] {
	return Array.from({ length: count }, (_, index) =>
		workItems.create(
			{
				project: "AP",
				kind: "task",
				title: `Task ${index + 1}`,
				description: "Not shown in a briefing.",
			},
			api,
		),
	);
}

function claim(log: EventLog, item: string, actor = session): void {
	log.add({
		project: "AP",
		actor,
		kind: "item-claimed",
		details: { item },
	});
}

function finish(log: EventLog, item: string): void {
	log.add({
		project: "AP",
		actor: session,
		kind: "item-finished",
		details: { item },
	});
}

function handOff(log: EventLog, learned: string, actor = session): void {
	log.add({
		project: "AP",
		actor,
		kind: "handoff-recorded",
		details: { done: "What was done.", left: "What is left.", learned },
	});
}

function idsOf(items: readonly { readonly id: string }[]): string[] {
	return items.map((item) => item.id);
}

test("a new project's briefing is empty", () => {
	const { briefings } = recordWithTwoProjects();

	assert.deepEqual(briefings.get("AP"), {
		deadSessions: [],
		claims: [],
		startedItems: [],
		openItems: [],
		openItemsNotShown: 0,
	});
});

test("an open item is shown with its id, kind and title, and nothing more", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	workItems.create(
		{
			project: "AP",
			kind: "feature",
			title: "Notes on items",
			description: "Fetched with a separate call, when the agent needs it.",
		},
		api,
	);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(openItems, [
		{ id: "AP-1", kind: "feature", title: "Notes on items" },
	]);
});

test("a started item is shown with its id, kind and title, and nothing more", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");

	const { startedItems } = briefings.get("AP");

	assert.deepEqual(startedItems, [
		{ id: "AP-1", kind: "task", title: "Task 1" },
	]);
});

test("a started item is not shown among the open items", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 2);
	claim(log, "AP-1");

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), ["AP-2"]);
});

test("a done item is shown in neither list", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");
	finish(log, "AP-1");

	const { startedItems, openItems } = briefings.get("AP");

	assert.deepEqual([startedItems, openItems], [[], []]);
});

test("the open items are shown in the order they were created", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 3);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), ["AP-1", "AP-2", "AP-3"]);
});

test("only the first ten open items are shown", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	const created = createItems(workItems, 12);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), created.slice(0, 10));
});

test("the open items that are not shown are counted", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 12);

	const { openItemsNotShown } = briefings.get("AP");

	assert.equal(openItemsNotShown, 2);
});

test("every started item is shown, however many there are", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	const created = createItems(workItems, 12);
	for (const item of created) {
		claim(log, item);
	}

	const { startedItems } = briefings.get("AP");

	assert.deepEqual(idsOf(startedItems), created);
});

test("a held item is shown among the claims, with the session that holds it", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");

	const { claims } = briefings.get("AP");

	assert.deepEqual(claims, [
		{ id: "AP-1", kind: "task", title: "Task 1", heldBy: 7 },
	]);
});

test("the claims of every session are shown", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 2);
	claim(log, "AP-1");
	claim(log, "AP-2", anotherSession);

	const { claims } = briefings.get("AP");

	assert.deepEqual(
		claims.map(({ id, heldBy }) => ({ id, heldBy })),
		[
			{ id: "AP-1", heldBy: 7 },
			{ id: "AP-2", heldBy: 8 },
		],
	);
});

test("a claim that ended is not shown among the claims", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 2);
	claim(log, "AP-1");
	claim(log, "AP-2");

	const { claims } = briefings.get("AP");

	assert.deepEqual(idsOf(claims), ["AP-2"]);
});

test("a held item is also shown among the started items", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");

	const { startedItems } = briefings.get("AP");

	assert.deepEqual(idsOf(startedItems), ["AP-1"]);
});

test("a briefing shows the last handoff, with its session", () => {
	const { log, briefings } = recordWithTwoProjects();
	handOff(log, "What was learned.");

	const { lastHandoff } = briefings.get("AP");

	assert.ok(lastHandoff);
	const { at: _at, ...shown } = lastHandoff;
	assert.deepEqual(shown, {
		session: 7,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
	});
});

test("a briefing shows when the last handoff was recorded", () => {
	const { log, briefings } = recordWithTwoProjects();
	handOff(log, "What was learned.");

	const { lastHandoff } = briefings.get("AP");

	assert.equal(lastHandoff?.at.toString(), "2026-12-04T12:00:00Z");
});

test("a briefing shows only the most recent handoff", () => {
	const { log, briefings } = recordWithTwoProjects();
	handOff(log, "Learned first.");
	handOff(log, "Learned last.", anotherSession);

	const { lastHandoff } = briefings.get("AP");

	assert.equal(lastHandoff?.learned, "Learned last.");
});

test("a briefing with no handoff before it has no last handoff", () => {
	const { briefings } = recordWithTwoProjects();

	assert.equal("lastHandoff" in briefings.get("AP"), false);
});

test("the claim of a session that handed off is not shown among the claims", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");
	handOff(log, "What was learned.");

	const { claims } = briefings.get("AP");

	assert.deepEqual(claims, []);
});

test("a briefing leaves out the items of other projects", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);

	assert.deepEqual(briefings.get("XY"), {
		deadSessions: [],
		claims: [],
		startedItems: [],
		openItems: [],
		openItemsNotShown: 0,
	});
});

test("the briefing of a project that does not exist is refused", () => {
	const { briefings } = recordWithTwoProjects();

	assert.throws(() => briefings.get("ZZ"), UnknownProjectError);
});
