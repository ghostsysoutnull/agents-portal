import assert from "node:assert/strict";
import { test } from "node:test";
import { McpEndpoint } from "../../src/mcp/mcp-endpoint.ts";
import {
	eventKinds,
	noon,
	Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import { MCP_HEADERS, McpClient } from "./mcp-client.ts";

// The rules are in docs/design/retrospective.md, "The defects with a cause
// and the work finished since the last one (AP-144)".

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

function call(portal: Portal, args: object) {
	return new McpClient(portal).call("retrospective", { session: 1, ...args });
}

// The addresses of the REST API a call of the tool by the session 1 asks
// for, in the order asked, through an endpoint of the tools that counts them.
// The last is always the measure of the tool call.
async function addressesAskedBy(
	portal: Portal,
	args: object,
): Promise<string[]> {
	const addresses: string[] = [];
	const api = portal.toolsRestApi();
	const endpoint = new McpEndpoint({
		api: {
			request: (path, init) => {
				addresses.push(`${init.method} ${path}`);
				return api.request(path, init);
			},
		},
		logger: portal.logger(),
	});
	const message = {
		jsonrpc: "2.0",
		id: 1,
		method: "tools/call",
		params: { name: "retrospective", arguments: { session: 1, ...args } },
	};
	await endpoint.serve(
		new Request("http://127.0.0.1:4270/mcp/AP", {
			method: "POST",
			headers: MCP_HEADERS,
			body: JSON.stringify(message),
		}),
		"AP",
	);
	return addresses;
}

// The project AP with the session 1, opened by the Claude Code session of
// the fixture batches, and the session 2, which reports nothing.
async function portalWithReportingSession(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	return portal;
}

// What the session 1 spent on its work item: a model request that cost so
// much and worked so many minutes, up to a minute before the finish. A
// request made at the moment of the finish is no longer on the work item.
type Spent = {
	readonly costUsd: number;
	readonly minutes: number;
	readonly finishedAtMinute: number;
};

// The work item is created with the title, and the session 1 claims it at
// the clock's time, does what else there is to do while it holds it,
// reports what it spent, and finishes it.
// biome-ignore lint/complexity/useMaxParams: a test reads best as what, what it cost, and what else.
async function finishWithUsage(
	portal: Portal,
	newItem: { readonly kind: string; readonly title: string },
	{ costUsd, minutes, finishedAtMinute }: Spent,
	whileHeld: (item: string) => Promise<void> = async () => {},
): Promise<string> {
	const { body } = await portal.post("/projects/AP/items", {
		...newItem,
		description: "",
		session: 1,
		claim: true,
	});
	await whileHeld(body.item.id);
	portal.atMinute(finishedAtMinute);
	await portal.postLogs(
		batchOf({
			...apiRequest(noon.add({ minutes: finishedAtMinute - 1 })),
			cost_usd: { doubleValue: costUsd },
			duration_ms: { intValue: minutes * 60_000 },
		}),
	);
	await portal.post(`/projects/AP/items/${body.item.id}/finish`, {
		session: 1,
	});
	return body.item.id;
}

async function recordFinding(
	portal: Portal,
	item: string,
	outcome: object,
): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/finding`, {
		foundBy: "reviewer",
		text: "A finding.",
		...outcome,
	});
}

const FAULT = { countsAgainst: "main" };
const REJECTED = { rejected: true };

// The session 2 claims the defect and finishes it with the cause.
async function finishDefect(
	portal: Portal,
	defect: string,
	cause: string,
): Promise<void> {
	await portal.post(`/projects/AP/items/${defect}/claim`, { session: 2 });
	await portal.post(`/projects/AP/items/${defect}/finish`, {
		session: 2,
		cause,
	});
}

// The lines of the two sections, out of the reading's text.
function sectionLines(text: string): string[] {
	const lines = text.split("\n");
	const from = lines.findIndex((line) => line.startsWith("Defects with"));
	const to = lines.findIndex((line) => line.startsWith("Findings under"));
	return lines.slice(from, to);
}

// AP-2, a feature, cost $4.12 and worked 20 min, with 2 faults and 1
// rejected finding. AP-1, a defect it caused, has no data and 1 fault. AP-3,
// a task, cost $0.25 and worked 5 min, with no finding. All within 30
// minutes, so that the session 1 is never taken for dead.
async function portalWithThreeFinished(): Promise<Portal> {
	const portal = await portalWithReportingSession();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A test fails now and then.",
		description: "",
	});
	await recordFinding(portal, "AP-1", FAULT);
	const feature = await finishWithUsage(
		portal,
		{ kind: "feature", title: "Suggestions are made and judged" },
		{ costUsd: 4.12, minutes: 20, finishedAtMinute: 21 },
		async (item) => {
			await recordFinding(portal, item, FAULT);
			await recordFinding(portal, item, FAULT);
			await recordFinding(portal, item, REJECTED);
		},
	);
	await finishDefect(portal, "AP-1", feature);
	await finishWithUsage(
		portal,
		{ kind: "task", title: "A note on the plan" },
		{ costUsd: 0.25, minutes: 5, finishedAtMinute: 27 },
	);
	return portal;
}

// AP-1 has 2 faults and 1 rejected finding, and nothing is finished.
async function portalWithFindingsOnly(): Promise<Portal> {
	const portal = await portalWithReportingSession();
	await portal.post("/projects/AP/items", task("A task"));
	await recordFinding(portal, "AP-1", FAULT);
	await recordFinding(portal, "AP-1", FAULT);
	await recordFinding(portal, "AP-1", REJECTED);
	return portal;
}

test("read writes the defects with a cause and the work items finished, word for word", async () => {
	const portal = await portalWithThreeFinished();

	const answer = await call(portal, { action: "read" });

	assert.deepEqual(sectionLines(answer.text), [
		"Defects with a cause since the project began:",
		"- AP-1, A test fails now and then.: caused by AP-2, Suggestions are made and judged.",
		"Work items finished since the project began, 3 in all, 1 with no data: $4.37, 25 min working, 3 faults, 1 rejected.",
		"- AP-2, feature, $4.12, 20 min working, 2 faults, 1 rejected: Suggestions are made and judged.",
		"- AP-1, defect, no data, 1 fault: A test fails now and then.",
		"- AP-3, task, $0.25, 5 min working, no fault: A note on the plan.",
	]);
});

test("the two sections come after the suggestions and before the findings under no kind", async () => {
	const portal = await portalWithFindingsOnly();

	const answer = await call(portal, { action: "read" });

	assert.equal(
		answer.text,
		[
			"Retrospectives: none",
			"Kinds of fault: none",
			"Suggestions: none",
			"Defects with a cause since the project began: none",
			"Work items finished since the project began: none",
			"Findings under no kind, 3 in all:",
			"- AP-1 finding 1, fault, found by reviewer, counts against main: A finding.",
			"- AP-1 finding 2, fault, found by reviewer, counts against main: A finding.",
			"- AP-1 finding 3, rejected, found by reviewer: A finding.",
		].join("\n"),
	);
});

test("start reads the work since the retrospective before the one it starts, all with no data on the first line", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, { action: "start", session: 2 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 2 });

	const answer = await call(portal, { action: "start" });

	assert.deepEqual(sectionLines(answer.text), [
		"Defects with a cause since retrospective 1: none",
		"Work items finished since retrospective 1, 1 in all, 1 with no data: no data, no fault.",
		"- AP-1, task, no data, no fault: The first task.",
	]);
});

test("money below a cent that is not zero reads under $0.01", async () => {
	const portal = await portalWithReportingSession();
	await finishWithUsage(
		portal,
		{ kind: "task", title: "A small task" },
		{ costUsd: 0.004, minutes: 2, finishedAtMinute: 3 },
	);

	const answer = await call(portal, { action: "read" });

	assert.deepEqual(sectionLines(answer.text).slice(1), [
		"Work items finished since the project began, 1 in all: under $0.01, 2 min working, no fault.",
		"- AP-1, task, under $0.01, 2 min working, no fault: A small task.",
	]);
});

test("a cause's title that ends with a full stop gets no second one", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/edit", { title: "The cause." });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/edit", { kind: "defect" });
	await finishDefect(portal, "AP-2", "AP-1");

	const answer = await call(portal, { action: "read" });

	assert.deepEqual(sectionLines(answer.text).slice(0, 2), [
		"Defects with a cause since the project began:",
		"- AP-2, The second task: caused by AP-1, The cause.",
	]);
});

test("a refused start makes no second call, and the tool call is measured", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, { action: "start", session: 2 });

	const addresses = await addressesAskedBy(portal, { action: "start" });

	assert.deepEqual(addresses, [
		"POST /projects/AP/retrospectives",
		"POST /projects/AP/sessions/1/tool-call",
	]);
});

test("start and read ask for the work since the last one after their own call, naming no session", async () => {
	const portal = await portalWithTwoSessions();

	const asked = [
		await addressesAskedBy(portal, { action: "start" }),
		await addressesAskedBy(portal, { action: "read" }),
	];

	assert.deepEqual(asked, [
		[
			"POST /projects/AP/retrospectives",
			"GET /projects/AP/retrospectives/since-last",
			"POST /projects/AP/sessions/1/tool-call",
		],
		[
			"GET /projects/AP/retrospectives?session=1",
			"GET /projects/AP/retrospectives/since-last",
			"POST /projects/AP/sessions/1/tool-call",
		],
	]);
});

test("a refused start's refusal is the whole answer", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, { action: "start", session: 2 });

	const answer = await call(portal, { action: "start" });

	assert.deepEqual(
		[answer.isError, answer.text],
		[
			true,
			"Work item AP-3 is held by session 2: claim another work item, or ask that session to finish or hand off.",
		],
	);
});

test("read is one sign of life and one tool call measured, for its two calls", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	await call(portal, { action: "read" });

	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"session-seen",
		"tool-call-measured",
	]);
});

test("of the six actions, only start and read write the two sections", async () => {
	const portal = await portalWithTwoSessions();
	await recordFinding(portal, "AP-1", FAULT);
	const answers = [
		await call(portal, { action: "start" }),
		await call(portal, {
			action: "kind",
			name: "a rule with a gap",
			belongs: "What belongs here.",
		}),
		await call(portal, {
			action: "sort",
			findings: [{ item: "AP-1", number: 1, kind: 1 }],
		}),
		await call(portal, {
			action: "suggest",
			text: "The brief says what a missing field gets.",
			kind: 1,
		}),
		await call(portal, {
			action: "state",
			suggestion: 1,
			state: "in-effect",
			commit: COMMIT,
		}),
		await call(portal, { action: "read" }),
	];

	assert.deepEqual(
		answers.map(({ isError, text }) => [
			isError,
			text.includes("\nWork items finished since the project began: none"),
		]),
		[
			[false, true],
			[false, false],
			[false, false],
			[false, false],
			[false, false],
			[false, true],
		],
	);
});
