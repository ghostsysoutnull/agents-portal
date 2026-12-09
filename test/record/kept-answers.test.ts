import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

// What the answers keep, since AP-120: a portal that has answered before, and
// kept what it worked out, answers every address exactly as a portal that
// starts on the same record and works everything out anew. The record grows
// one step at a time, and after each step every answer is compared, as text.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const ORIGIN = "http://127.0.0.1:4270";

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const THIRD = "33333333-3333-4333-8333-333333333333";
const FOURTH = "44444444-4444-4444-8444-444444444444";
const MINUTE = 60_000;

const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

type Clock = { now: Temporal.Instant };

type Asking = { request(path: string): Promise<Response> | Response };

function appOver(record: PortalRecord, clock: Clock): Asking {
	const app = assembleApp({
		record,
		allowedHosts: ["127.0.0.1:4270"],
		clock: { now: () => clock.now },
		timeZone: "UTC",
		output: { print: () => {} },
	});
	return { request: (path) => app.request(`${ORIGIN}/api${path}`) };
}

// The addresses that read a project's record: for both projects, the
// project's own, each work item and each session of the project AP, and the
// ones a step asks for too once their thing exists.
function pathsToAsk(
	items: number,
	sessions: number,
	more: readonly string[],
): string[] {
	const paths = ["/projects"];
	for (const project of ["AP", "XY"]) {
		const base = `/projects/${project}`;
		paths.push(
			base,
			`${base}/activity`,
			`${base}/briefing`,
			`${base}/commits`,
			`${base}/events`,
			`${base}/handoffs`,
			`${base}/items`,
			`${base}/sessions`,
			`${base}/totals`,
			`${base}/totals?days=7`,
			`${base}/totals?days=30`,
			`${base}/search?text=thing`,
			`${base}/slices`,
			`${base}/epics`,
			`${base}/repository`,
		);
	}
	for (let item = 1; item <= items; item++) {
		paths.push(`/projects/AP/items/AP-${item}`);
	}
	for (let session = 1; session <= sessions; session++) {
		paths.push(`/projects/AP/sessions/${session}`);
	}
	return [...paths, ...more];
}

async function answersOf(
	asking: Asking,
	paths: readonly string[],
): Promise<Map<string, string>> {
	const answers = new Map<string, string>();
	for (const path of paths) {
		const response = await asking.request(path);
		answers.set(path, `${response.status} ${await response.text()}`);
	}
	return answers;
}

// The record of the project AP, written through the portal that keeps, with
// a clock the steps move on.
class Scenario {
	readonly database = new DatabaseSync(":memory:");
	readonly clock: Clock = { now: noon };
	readonly kept: PortalRecord;
	readonly #keptApp: Asking;
	#items = 0;
	#sessions = 0;
	readonly #more: string[] = [];

	constructor() {
		this.kept = assembleRecord(this.database, { now: () => this.clock.now });
		this.#keptApp = appOver(this.kept, this.clock);
	}

	atMinute(minutes: number): void {
		this.clock.now = noon.add({ minutes });
	}

	// Asks this address too, from now on.
	alsoAsk(path: string): void {
		this.#more.push(path);
	}

	atTimeAfterNoon(sinceNoon: Temporal.DurationLike): void {
		this.clock.now = noon.add(sinceNoon);
	}

	createItem(kind: "task" | "feature" | "defect", title: string): string {
		this.#items++;
		return this.kept.workItems.create(
			{ project: "AP", kind, title, description: "A thing to do." },
			api,
		);
	}

	openSession(claudeCodeSessionId: string): number {
		this.#sessions++;
		return this.kept.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}

	// Every answer of the portal that keeps, against those of a portal that
	// starts now on the same record.
	async expectSameAnswers(step: string): Promise<void> {
		const paths = pathsToAsk(this.#items, this.#sessions, this.#more);
		const keptAnswers = await answersOf(this.#keptApp, paths);
		const fresh = assembleRecord(this.database, { now: () => this.clock.now });
		const freshAnswers = await answersOf(appOver(fresh, this.clock), paths);
		for (const path of paths) {
			assert.match(keptAnswers.get(path) ?? "", /^200 /, `${step}: ${path}`);
			assert.equal(
				keptAnswers.get(path),
				freshAnswers.get(path),
				`after "${step}", the answer of ${path}`,
			);
		}
	}

	// The same, at the time of the step, then at a later time past the limit
	// of silence, then at the time of the step again: what is kept does not
	// depend on the time an answer was worked out for.
	async expectSameAnswersAtEachTime(step: string): Promise<void> {
		const time = this.clock.now;
		await this.expectSameAnswers(step);
		this.clock.now = time.add({ minutes: 45 });
		await this.expectSameAnswers(`${step}, 45 minutes later`);
		this.clock.now = time;
		await this.expectSameAnswers(`${step}, back at its time`);
	}
}

function modelRequest(session: string, from: number, to: number): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: session,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
	};
}

// A model request of the Explore sub-agent of a session.
function subAgentRequest(session: string, from: number, to: number): Report {
	return { ...modelRequest(session, from, to), ...EXPLORE };
}

function toolRun(session: string, from: number, to: number): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId: session,
		madeAt: noon.add({ minutes: to }),
		tool: "Bash",
		durationMs: (to - from) * MINUTE,
		inputBytes: 64,
		resultBytes: 11,
	};
}

type CommitMade = {
	readonly id: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly minute: number;
};

function commit({ id, parents, message, minute }: CommitMade) {
	return {
		id,
		parents,
		message,
		author: "A developer",
		at: noon.add({ minutes: minute }),
	};
}

function subAgentFinished(session: string, minute: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId: session,
		madeAt: noon.add({ minutes: minute }),
		...EXPLORE,
		model: "claude-haiku-5-5",
	};
}

test("a portal that keeps answers every address as one that starts anew, step by step", async () => {
	const scenario = new Scenario();
	const { kept } = scenario;
	kept.projects.create({ key: "AP", name: "Agents Portal" }, api);
	kept.projects.create({ key: "XY", name: "Another project" }, api);
	await scenario.expectSameAnswersAtEachTime("two projects, nothing in them");

	scenario.createItem("task", "The first thing");
	scenario.createItem("feature", "The second thing");
	scenario.createItem("defect", "The third thing goes wrong");
	scenario.createItem("task", "The fourth thing");
	scenario.createItem("task", "The fifth thing");
	const first = scenario.openSession(FIRST);
	const second = scenario.openSession(SECOND);
	const newGroup = { project: "AP", title: "A thing", description: "" };
	kept.slices.create(newGroup, api);
	kept.epics.create(newGroup, api);
	kept.workItems.place({ item: "AP-1", slice: 1 }, api);
	kept.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);
	kept.workItems.create(
		{ project: "XY", kind: "task", title: "A thing", description: "" },
		api,
	);
	const inXY = kept.sessions.open({
		project: "XY",
		agent: "Claude Code",
		claudeCodeSessionId: THIRD,
	});
	kept.claims.begin({ item: "XY-1", session: inXY });
	for (const path of [
		"/projects/AP/slices/1",
		"/projects/AP/epics/1",
		"/projects/XY/items/XY-1",
		"/projects/XY/sessions/1",
	]) {
		scenario.alsoAsk(path);
	}
	await scenario.expectSameAnswersAtEachTime(
		"five work items in a slice and an epic, two sessions, and XY's own",
	);

	scenario.atMinute(1);
	kept.claims.begin({ item: "AP-1", session: first });
	await scenario.expectSameAnswers("session 1 claims AP-1");

	scenario.atMinute(5);
	kept.reports.take([modelRequest(FIRST, 1, 3), toolRun(FIRST, 3, 4)]);
	await scenario.expectSameAnswersAtEachTime("session 1 reports on AP-1");

	scenario.atMinute(8);
	kept.reports.take([subAgentRequest(FIRST, 5, 7), subAgentFinished(FIRST, 8)]);
	await scenario.expectSameAnswers("a sub-agent of session 1 runs and ends");

	scenario.atMinute(10);
	kept.claims.begin({ item: "AP-2", session: first });
	await scenario.expectSameAnswers("session 1 claims AP-2, which ends AP-1");

	scenario.atMinute(11);
	kept.reports.take([modelRequest(FIRST, 8, 9)]);
	await scenario.expectSameAnswers("a report made during AP-1 comes late");

	scenario.atMinute(12);
	kept.reports.take([modelRequest(FIRST, 10, 12), toolRun(FIRST, 11, 12)]);
	kept.findings.record(
		{
			item: "AP-2",
			foundBy: "reviewer",
			text: "A thing was wrong.",
			countsAgainst: "main",
		},
		api,
	);
	kept.findings.record(
		{
			item: "AP-2",
			foundBy: "reviewer",
			text: "A thing was not wrong.",
			rejected: true,
		},
		api,
	);
	await scenario.expectSameAnswers("two findings on AP-2");

	scenario.atMinute(14);
	kept.claims.finish({
		item: "AP-2",
		session: first,
		closingNote: "The second thing is done.",
	});
	await scenario.expectSameAnswersAtEachTime("session 1 finishes AP-2");

	scenario.atMinute(15);
	kept.claims.begin({ item: "AP-3", session: second });
	kept.reports.take([
		modelRequest(SECOND, 15, 16),
		subAgentRequest(SECOND, 14, 15),
		modelRequest(THIRD, 14, 15),
	]);
	await scenario.expectSameAnswers(
		"session 2 claims AP-3, its sub-agent runs on, XY's session reports",
	);

	scenario.atMinute(17);
	kept.claims.finish({ item: "AP-3", session: second, cause: "AP-1" });
	kept.workItems.edit(
		{ item: "AP-4", kind: "defect", title: "It breaks" },
		api,
	);
	await scenario.expectSameAnswers("AP-3 done with its cause, AP-4 edited");

	scenario.atMinute(18);
	kept.claims.begin({ item: "AP-4", session: second });
	kept.reports.take([toolRun(SECOND, 17, 18)]);
	await scenario.expectSameAnswers("session 2 claims AP-4");

	scenario.atMinute(19);
	kept.commits.takeState(
		{
			project: "AP",
			commits: [
				commit({
					id: "c0",
					parents: [],
					message: "AP-4: it breaks less",
					minute: 19,
				}),
			],
			branches: [{ name: "main", tip: "c0" }],
		},
		api,
	);
	await scenario.expectSameAnswersAtEachTime("a commit while AP-4 is held");

	scenario.atMinute(20);
	kept.workItems.edit({ item: "AP-3", kind: "task" }, api);
	await scenario.expectSameAnswers("AP-3, a defect with its cause, is a task");

	scenario.atMinute(60);
	await scenario.expectSameAnswers("session 2 is silent past the limit");

	scenario.atMinute(60);
	kept.archive.archiveWorkItem("AP-4", api);
	await scenario.expectSameAnswers("AP-4 of the lapsed claim is archived");

	scenario.atMinute(61);
	kept.reports.take([modelRequest(SECOND, 60, 61)]);
	await scenario.expectSameAnswersAtEachTime("session 2 comes back");

	scenario.atMinute(62);
	kept.archive.archiveWorkItem("AP-5", api);
	kept.workItems.create(
		{ project: "XY", kind: "task", title: "A thing", description: "" },
		api,
	);
	await scenario.expectSameAnswers("AP-5 archived, a work item in XY");

	scenario.atMinute(63);
	kept.commits.takeState(
		{
			project: "AP",
			commits: [
				commit({
					id: "c1",
					parents: ["c0"],
					message: "AP-1: the first thing",
					minute: 62,
				}),
			],
			branches: [{ name: "main", tip: "c1" }],
		},
		api,
	);
	await scenario.expectSameAnswers("a commit of AP-1 recorded");

	scenario.atMinute(64);
	kept.archive.restoreWorkItem("AP-5", api);
	kept.handoffs.record({
		project: "AP",
		session: first,
		done: "- The second thing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});
	await scenario.expectSameAnswersAtEachTime("AP-5 back, session 1 hands off");

	scenario.atTimeAfterNoon({ hours: 8 * 24 });
	const third = scenario.openSession(FOURTH);
	kept.claims.begin({ item: "AP-5", session: third });
	kept.reports.take([modelRequest(FOURTH, 8 * 24 * 60 - 2, 8 * 24 * 60 - 1)]);
	kept.claims.finish({ item: "AP-5", session: third });
	await scenario.expectSameAnswersAtEachTime(
		"eight days on, session 3 does AP-5, and seven days cut the record",
	);
});

test("a portal that keeps answers what another portal recorded since", async () => {
	const scenario = new Scenario();
	const { kept } = scenario;
	kept.projects.create({ key: "AP", name: "Agents Portal" }, api);
	kept.projects.create({ key: "XY", name: "Another project" }, api);
	scenario.createItem("task", "The first thing");
	const first = scenario.openSession(FIRST);
	kept.claims.begin({ item: "AP-1", session: first });
	await scenario.expectSameAnswers("session 1 claims AP-1");

	const other = assembleRecord(scenario.database, {
		now: () => scenario.clock.now,
	});
	scenario.atMinute(4);
	other.reports.take([modelRequest(FIRST, 1, 4)]);
	await scenario.expectSameAnswers("another portal records a report");

	scenario.atMinute(5);
	other.claims.finish({ item: "AP-1", session: first });
	await scenario.expectSameAnswers("another portal records the finish");
});
