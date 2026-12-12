import { callTimeOf } from "./sample-clock.ts";
import type { FilledAddress } from "./scenario-routes.ts";
import type { InputSample, QuerySample } from "./taken-input.ts";

// A call of the scenario: its method, its address with every part filled,
// and its own query or body, where the made one would be refused, would
// leave the record in the way of a later call, or would answer with nothing
// to show.
export type ScenarioCall = FilledAddress & InputSample;

// A query worked out from the call's place in the list: the time of the last
// call before it that wrote.
type QueryAfterWrite = (lastWriteAt: Temporal.Instant) => QuerySample;

type ListedCall = FilledAddress & {
	readonly query?: QuerySample | QueryAfterWrite;
	readonly body?: unknown;
};

// The project the made body of a new project names.
const PROJECT = "/api/projects/AP";
const FIRST_ITEM = `${PROJECT}/items/AP-1`;
const DEFECT = `${PROJECT}/items/AP-2`;
const OPEN_TASK = `${PROJECT}/items/AP-3`;
// The name the made body of a new worktree gives it.
const WORKTREE = `${PROJECT}/worktrees/text`;

const COMMIT = "4f2a9c1e8b7d6a5f3e2c1b0a9f8e7d6c5b4a3f2e";

// The calls, in their order: each leaves what the calls after it need.
const SCENARIO: readonly ListedCall[] = [
	{ method: "POST", address: "/api/projects" },
	{ method: "GET", address: "/api/projects" },
	{ method: "GET", address: PROJECT },
	{ method: "POST", address: `${PROJECT}/lead` },
	{ method: "GET", address: `${PROJECT}/briefing` },
	{ method: "POST", address: `${PROJECT}/slices` },
	{ method: "POST", address: `${PROJECT}/epics` },
	{ method: "POST", address: `${PROJECT}/items` },
	{
		method: "POST",
		address: `${PROJECT}/items`,
		body: { kind: "defect", title: "text", description: "text" },
	},
	{
		method: "POST",
		address: `${PROJECT}/items`,
		body: { kind: "task", title: "text", description: "text" },
	},
	{ method: "POST", address: `${FIRST_ITEM}/edit` },
	{ method: "POST", address: `${FIRST_ITEM}/note` },
	{ method: "POST", address: `${FIRST_ITEM}/place` },
	{
		method: "POST",
		address: `${FIRST_ITEM}/finding`,
		body: { foundBy: "text", text: "text", countsAgainst: "text", session: 1 },
	},
	{
		method: "POST",
		address: `${FIRST_ITEM}/finding`,
		body: { foundBy: "text", text: "text", countsAgainst: "text", session: 1 },
	},
	{ method: "POST", address: `${FIRST_ITEM}/findings/1/reject` },
	{ method: "POST", address: `${FIRST_ITEM}/findings/2/withdraw` },
	{
		method: "POST",
		address: `${FIRST_ITEM}/finish`,
		body: { session: 1, closingNote: "text" },
	},
	{ method: "POST", address: `${DEFECT}/claim` },
	{ method: "POST", address: `${DEFECT}/release` },
	{ method: "POST", address: `${DEFECT}/claim` },
	{
		method: "POST",
		address: `${DEFECT}/finish`,
		body: { session: 1, closingNote: "text", cause: "AP-1" },
	},
	{
		method: "POST",
		address: `${DEFECT}/cause`,
		body: { cause: "AP-3", session: 1 },
	},
	{ method: "POST", address: `${OPEN_TASK}/archive` },
	{ method: "POST", address: `${OPEN_TASK}/restore` },
	{
		method: "POST",
		address: `${PROJECT}/order`,
		body: { items: ["AP-3"], session: 1 },
	},
	{ method: "POST", address: `${PROJECT}/slices/1/edit` },
	{ method: "POST", address: `${PROJECT}/slices/1/archive` },
	{ method: "POST", address: `${PROJECT}/slices/1/restore` },
	{ method: "POST", address: `${PROJECT}/slice-order` },
	{ method: "POST", address: `${PROJECT}/epics/1/edit` },
	{ method: "POST", address: `${PROJECT}/epics/1/archive` },
	{ method: "POST", address: `${PROJECT}/epics/1/restore` },
	{ method: "POST", address: `${PROJECT}/retrospectives` },
	{ method: "POST", address: `${PROJECT}/retrospectives/kinds` },
	{
		method: "POST",
		address: `${PROJECT}/retrospectives/sort`,
		body: { session: 1, findings: [{ item: "AP-1", number: 1, kind: 1 }] },
	},
	{ method: "POST", address: `${PROJECT}/retrospectives/suggestions` },
	{
		method: "POST",
		address: `${PROJECT}/retrospectives/suggestions/1/state`,
	},
	{
		method: "POST",
		address: `${PROJECT}/repository`,
		body: {
			commits: [
				{
					id: COMMIT,
					parents: [],
					message: "text",
					author: "text",
					at: "2026-01-01T00:00:00Z",
				},
			],
			branches: [{ name: "main", remote: "origin", tip: COMMIT }],
			remotes: [{ name: "origin", web: "https://github.com/owner/repository" }],
		},
	},
	{ method: "POST", address: `${PROJECT}/clone` },
	{ method: "POST", address: `${PROJECT}/worktrees` },
	{ method: "GET", address: `${PROJECT}/worktrees` },
	{ method: "POST", address: `${WORKTREE}/bring-up-to-date` },
	{ method: "POST", address: `${WORKTREE}/remove` },
	{ method: "POST", address: `${PROJECT}/worktrees/reports` },
	{
		method: "POST",
		address: `${PROJECT}/telegram`,
		body: { on: false },
	},
	{ method: "POST", address: `${PROJECT}/questions` },
	{ method: "POST", address: `${PROJECT}/questions` },
	{ method: "POST", address: `${PROJECT}/questions/1/answer` },
	{ method: "POST", address: `${PROJECT}/questions/2/answer-on-page` },
	{ method: "POST", address: `${PROJECT}/questions/1/wait` },
	{ method: "POST", address: `${PROJECT}/messages` },
	{ method: "POST", address: `${PROJECT}/sessions/1/tool-call` },
	{ method: "POST", address: "/api/context" },
	{
		method: "GET",
		address: `${PROJECT}/events`,
		query: (lastWriteAt) => ({ from: lastWriteAt.toString() }),
	},
	{ method: "GET", address: "/api/standings" },
	{ method: "GET", address: "/api/activity" },
	{
		method: "GET",
		address: `${PROJECT}/search`,
		query: { text: "text", kind: "task", status: "open" },
	},
	{
		method: "GET",
		address: `${PROJECT}/items`,
		query: { text: "text", kind: "feature", status: "done" },
	},
	{ method: "GET", address: FIRST_ITEM },
	{ method: "GET", address: `${PROJECT}/slices` },
	{ method: "GET", address: `${PROJECT}/slices/1` },
	{ method: "GET", address: `${PROJECT}/epics` },
	{ method: "GET", address: `${PROJECT}/epics/1` },
	{ method: "GET", address: `${PROJECT}/activity` },
	{ method: "GET", address: `${PROJECT}/timeline` },
	{ method: "GET", address: `${PROJECT}/totals` },
	{ method: "GET", address: `${PROJECT}/retrospectives` },
	{ method: "GET", address: `${PROJECT}/retrospectives/since-last` },
	{ method: "GET", address: `${PROJECT}/retrospectives/periods` },
	{ method: "GET", address: `${PROJECT}/retrospectives/1` },
	{ method: "GET", address: `${PROJECT}/repository` },
	{ method: "GET", address: `${PROJECT}/commits` },
	{ method: "GET", address: `${PROJECT}/questions` },
	{ method: "GET", address: `${PROJECT}/messages` },
	{ method: "GET", address: "/api/help" },
	{ method: "GET", address: "/api/help/new-project" },
	{ method: "GET", address: "/api/addresses" },
	{ method: "POST", address: `${PROJECT}/sessions/1/handing-off` },
	{
		method: "POST",
		address: `${PROJECT}/sessions/1/handoff`,
		body: {
			done: "text",
			left: "text",
			learned: "text",
			itemsDone: [{ item: "AP-1" }],
			itemsLeft: [{ item: "AP-3", text: "text" }],
		},
	},
	{ method: "GET", address: `${PROJECT}/sessions` },
	{ method: "GET", address: `${PROJECT}/sessions/1` },
	{ method: "GET", address: `${PROJECT}/handoffs` },
];

// The calls of the scenario, each query worked out from its place.
export function scenarioCalls(): readonly ScenarioCall[] {
	let lastWriteAt = callTimeOf(0);
	return SCENARIO.map(({ query, ...call }, place) => {
		const filled = typeof query === "function" ? query(lastWriteAt) : query;
		if (call.method === "POST") {
			lastWriteAt = callTimeOf(place);
		}
		return { ...call, ...(filled === undefined ? {} : { query: filled }) };
	});
}
