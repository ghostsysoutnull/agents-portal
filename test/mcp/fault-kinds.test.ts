import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	type Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

// The rules are in docs/design/retrospective.md, "Kinds of fault, and findings
// sorted into them (AP-125)".

const SILENCE_LIMIT_MINUTES = 30;

const CAME_BACK =
	"This session was taken for dead and is live again. Before this call it got its claim on AP-3 back.";

function call(portal: Portal, args: object) {
	return new McpClient(portal).call("retrospective", { session: 1, ...args });
}

function makeKind(portal: Portal, name: string, belongs: string) {
	return call(portal, { action: "kind", name, belongs });
}

function sort(portal: Portal, findings: object[]) {
	return call(portal, { action: "sort", findings });
}

async function recordFault(portal: Portal, item: string): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/finding`, {
		foundBy: "reviewer",
		text: "The refusal's status is not named.",
		countsAgainst: "main",
	});
}

// Session 1 holds retrospective 1, as AP-3. AP-1 has the fault 1 and the
// rejected finding 2, and AP-2 the fault 1.
async function portalWithFindings(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await call(portal, { action: "start" });
	await recordFault(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "tester",
		text: "The page has no title.",
		rejected: true,
	});
	await recordFault(portal, "AP-2");
	return portal;
}

// As portalWithFindings, with the kinds 1 and 2.
async function portalWithKinds(): Promise<Portal> {
	const portal = await portalWithFindings();
	await makeKind(
		portal,
		"a rule with a gap",
		"A rule that leaves a case unsaid.",
	);
	await makeKind(
		portal,
		"a test that cannot fail",
		"A test that passes with the rule taken out",
	);
	return portal;
}

const FIRST_TO_KIND_1 = { item: "AP-1", number: 1, kind: 1 };

const ALL_THREE = [
	FIRST_TO_KIND_1,
	{ item: "AP-1", number: 2, kind: 1 },
	{ item: "AP-2", number: 1, kind: 1 },
];

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

async function kindsAfter(portal: Portal, count: number): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(count);
}

test("kind answers the kind it made, then the kinds of fault, word for word", async () => {
	const portal = await portalWithFindings();
	await makeKind(
		portal,
		"a rule with a gap",
		"A rule that leaves a case unsaid.",
	);

	const answer = await makeKind(
		portal,
		"a test that cannot fail",
		"A test that passes with the rule taken out",
	);

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text,
		[
			"Kind 2 made: a test that cannot fail.",
			"Kinds of fault:",
			"- Kind 1, a rule with a gap (0 faults caught, 0 findings rejected): A rule that leaves a case unsaid.",
			"- Kind 2, a test that cannot fail (0 faults caught, 0 findings rejected): A test that passes with the rule taken out",
		].join("\n"),
	);
});

test("kind adds no second full stop to a name that ends with one", async () => {
	const portal = await portalWithFindings();

	const answer = await makeKind(portal, "a rule with a gap.", "What belongs.");

	assert.equal(answer.text.split("\n")[0], "Kind 1 made: a rule with a gap.");
});

test("sort answers how many it sorted, then the kinds and the findings under no kind, word for word", async () => {
	const portal = await portalWithKinds();

	const answer = await sort(portal, [FIRST_TO_KIND_1]);

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text,
		[
			"1 finding sorted.",
			"Kinds of fault:",
			"- Kind 1, a rule with a gap (1 fault caught, 0 findings rejected): A rule that leaves a case unsaid.",
			"- Kind 2, a test that cannot fail (0 faults caught, 0 findings rejected): A test that passes with the rule taken out",
			"Findings under no kind, 2 in all:",
			"- AP-1 finding 2, rejected, found by tester: The page has no title.",
			"- AP-2 finding 1, fault, found by reviewer, counts against main: The refusal's status is not named.",
		].join("\n"),
	);
});

test("sort says how many findings it sorted, in each wording", async () => {
	const portal = await portalWithKinds();

	const three = await sort(portal, ALL_THREE);
	const none = await sort(portal, [FIRST_TO_KIND_1]);
	await sort(portal, [{ item: "AP-1", number: 1, kind: 2 }]);
	const oneAndTwo = await sort(portal, ALL_THREE);

	assert.deepEqual(
		[three, none, oneAndTwo].map(({ text }) => text.split("\n")[0]),
		[
			"3 findings sorted.",
			"0 findings sorted. 1 was under that kind already.",
			"1 finding sorted. 2 were under that kind already.",
		],
	);
});

test("sort with all of them sorted says the kinds and that no finding is under no kind", async () => {
	const portal = await portalWithKinds();

	const answer = await sort(portal, ALL_THREE);

	assert.match(
		answer.text,
		/\(2 faults caught, 1 finding rejected\).*\nFindings under no kind: none$/s,
	);
});

test("read lists every finding under no kind when there are at most 200", async () => {
	const portal = await portalWithFindings();

	const answer = await call(portal, { action: "read" });

	assert.equal(
		answer.text.split("\n").slice(-4).join("\n"),
		[
			"Findings under no kind, 3 in all:",
			"- AP-1 finding 1, fault, found by reviewer, counts against main: The refusal's status is not named.",
			"- AP-1 finding 2, rejected, found by tester: The page has no title.",
			"- AP-2 finding 1, fault, found by reviewer, counts against main: The refusal's status is not named.",
		].join("\n"),
	);
});

test("read says how many findings there are in all, and that the oldest 200 are listed", async () => {
	const portal = await portalWithFindings();
	for (let count = 0; count < 198; count++) {
		await recordFault(portal, "AP-2");
	}

	const answer = await call(portal, { action: "read" });

	const lines = answer.text.split("\n");
	const heading = lines.indexOf(
		"Findings under no kind, 201 in all, the oldest 200 here:",
	);
	assert.notEqual(heading, -1);
	assert.equal(lines.length - heading - 1, 200);
});

test("an action that lacks its field is answered with the address's refusal", async () => {
	const portal = await portalWithFindings();

	const answer = await call(portal, { action: "kind", name: "a rule" });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The input does not fit at "belongs": /);
});

// The SDK refuses a call whose input does not fit before the portal sees it,
// so nothing is recorded, as for every tool.
test("a number given as text is refused by the schema, and records nothing", async () => {
	const portal = await portalWithKinds();
	const before = await countOf(portal);

	const answer = await sort(portal, [{ item: "AP-1", number: "1", kind: 1 }]);

	assert.equal(answer.isError, true);
	assert.equal(await countOf(portal), before);
});

test("201 findings are passed on to the address, which refuses them", async () => {
	const portal = await portalWithKinds();
	const before = await countOf(portal);
	const findings = Array.from({ length: 201 }, (_, index) => ({
		item: "AP-1",
		number: index + 1,
		kind: 1,
	}));

	const answer = await sort(portal, findings);

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The input does not fit at "findings": /);
	assert.deepEqual(await kindsAfter(portal, before), ["tool-call-measured"]);
});

test("a dead session that held the retrospective is told it came back, before the answer of kind and of sort", async () => {
	const portal = await portalWithKinds();
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	const kind = await makeKind(portal, "a third kind", "What belongs.");
	portal.atMinute(2 * SILENCE_LIMIT_MINUTES);

	const sorting = await sort(portal, ALL_THREE);

	assert.deepEqual(
		[kind, sorting].map(({ text }) => text.split("\n").slice(0, 2)),
		[
			[CAME_BACK, "Kind 3 made: a third kind."],
			[CAME_BACK, "3 findings sorted."],
		],
	);
});

test("the three new fields are described word for word", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "retrospective",
	);
	const { name, belongs, findings } = tool.inputSchema.properties;
	assert.deepEqual(
		[name.description, belongs.description, findings.description],
		[
			"For kind: what went wrong, not where, in a few words on one line, with no full stop.",
			"For kind: which faults belong under it, in one sentence on one line.",
			"For sort: up to 200 findings, each with its work item, its number and its kind.",
		],
	);
});
